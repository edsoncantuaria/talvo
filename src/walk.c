#include "dupfind.h"
#include <dirent.h>
#include <errno.h>
#include <fnmatch.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

char *xstrdup(const char *s) {
  size_t n = strlen(s) + 1;
  char *p = malloc(n);
  if (!p) { perror("malloc"); exit(3); }
  memcpy(p, s, n);
  return p;
}

char *path_join(const char *a, const char *b) {
  size_t la = strlen(a), lb = strlen(b);
  int slash = la > 0 && a[la - 1] != '/';
  char *p = malloc(la + (size_t)slash + lb + 1);
  if (!p) { perror("malloc"); exit(3); }
  memcpy(p, a, la);
  if (slash) p[la++] = '/';
  memcpy(p + la, b, lb + 1);
  return p;
}

static void vec_push(file_vec *v, file_ent ent) {
  if (v->len == v->cap) {
    v->cap = v->cap ? v->cap * 2 : 256;
    v->items = realloc(v->items, v->cap * sizeof *v->items);
    if (!v->items) { perror("realloc"); exit(3); }
  }
  v->items[v->len++] = ent;
}

void file_vec_free(file_vec *v) {
  for (size_t i = 0; i < v->len; i++) {
    free(v->items[i].path);
    for (size_t j = 0; j < v->items[i].n_aliases; j++)
      free(v->items[i].aliases[j]);
    free(v->items[i].aliases);
  }
  free(v->items);
  v->items = NULL; v->len = v->cap = 0;
}

typedef struct { dev_t dev; ino_t ino; } dir_id;
typedef struct { dir_id *items; size_t len, cap; } dir_vec;

static int dir_seen(dir_vec *v, dev_t dev, ino_t ino) {
  for (size_t i = 0; i < v->len; i++)
    if (v->items[i].dev == dev && v->items[i].ino == ino) return 1;
  if (v->len == v->cap) {
    v->cap = v->cap ? v->cap * 2 : 128;
    v->items = realloc(v->items, v->cap * sizeof *v->items);
    if (!v->items) { perror("realloc"); exit(3); }
  }
  v->items[v->len].dev = dev;
  v->items[v->len].ino = ino;
  v->len++;
  return 0;
}

static int excluded(const options *opt, const char *path) {
  const char *base = strrchr(path, '/');
  base = base ? base + 1 : path;
  for (size_t i = 0; i < opt->n_excludes; i++) {
    if (fnmatch(opt->excludes[i], base, 0) == 0) return 1;
    if (fnmatch(opt->excludes[i], path, 0) == 0) return 1;
  }
  return 0;
}

static void add_file(const options *opt, file_vec *out, stats *st,
                     const char *path, const struct stat *sb) {
  if (sb->st_size == 0 && !opt->include_empty) { st->skipped_other++; return; }
  if ((long long)sb->st_size < opt->min_size) { st->skipped_other++; return; }
  file_ent ent;
  memset(&ent, 0, sizeof ent);
  ent.path = xstrdup(path);
  ent.size = sb->st_size;
  ent.mtime = sb->st_mtime;
  ent.dev = sb->st_dev;
  ent.ino = sb->st_ino;
  vec_push(out, ent);
  st->scanned++;
}

static void walk_dir(const options *opt, file_vec *out, stats *st,
                     dir_vec *dirs, const char *path);

static void handle_entry(const options *opt, file_vec *out, stats *st,
                         dir_vec *dirs, const char *path) {
  struct stat sb;
  if (lstat(path, &sb) != 0) {
    fprintf(stderr, "dupfind: %s: %s\n", path, strerror(errno));
    st->errors++;
    return;
  }
  if (S_ISLNK(sb.st_mode)) {
    if (!opt->follow_symlinks) { st->skipped_links++; return; }
    if (stat(path, &sb) != 0) {
      fprintf(stderr, "dupfind: %s: %s\n", path, strerror(errno));
      st->errors++;
      return;
    }
  }
  if (S_ISDIR(sb.st_mode)) {
    if (dir_seen(dirs, sb.st_dev, sb.st_ino)) { st->skipped_other++; return; }
    walk_dir(opt, out, st, dirs, path);
  } else if (S_ISREG(sb.st_mode)) {
    if (!excluded(opt, path)) add_file(opt, out, st, path, &sb);
    else st->skipped_other++;
  } else {
    st->skipped_other++;
  }
}

static void walk_dir(const options *opt, file_vec *out, stats *st,
                     dir_vec *dirs, const char *path) {
  DIR *d = opendir(path);
  if (!d) {
    fprintf(stderr, "dupfind: %s: %s\n", path, strerror(errno));
    st->errors++;
    return;
  }
  struct dirent *de;
  while ((de = readdir(d)) != NULL) {
    if (strcmp(de->d_name, ".") == 0 || strcmp(de->d_name, "..") == 0) continue;
    char *child = path_join(path, de->d_name);
    if (excluded(opt, child)) { st->skipped_other++; free(child); continue; }
    handle_entry(opt, out, st, dirs, child);
    free(child);
  }
  closedir(d);
}

static int cmp_inode(const void *a, const void *b) {
  const file_ent *fa = a, *fb = b;
  if (fa->dev != fb->dev) return fa->dev < fb->dev ? -1 : 1;
  if (fa->ino != fb->ino) return fa->ino < fb->ino ? -1 : 1;
  return strcmp(fa->path, fb->path);
}

/* Same dev+inode = hardlinks of one file: keep one entry, list the rest as
   aliases so they never count as wasted space. */
static void merge_hardlinks(file_vec *v, stats *st) {
  if (v->len < 2) return;
  qsort(v->items, v->len, sizeof *v->items, cmp_inode);
  size_t w = 0;
  for (size_t r = 1; r < v->len; r++) {
    if (v->items[r].dev == v->items[w].dev &&
        v->items[r].ino == v->items[w].ino) {
      file_ent *keep = &v->items[w];
      if (keep->n_aliases == keep->cap_aliases) {
        keep->cap_aliases = keep->cap_aliases ? keep->cap_aliases * 2 : 4;
        keep->aliases = realloc(keep->aliases,
                                keep->cap_aliases * sizeof *keep->aliases);
        if (!keep->aliases) { perror("realloc"); exit(3); }
      }
      keep->aliases[keep->n_aliases++] = v->items[r].path;
      st->hardlink_aliases++;
    } else {
      v->items[++w] = v->items[r];
    }
  }
  v->len = w + 1;
}

int walk_collect(const options *opt, file_vec *out, stats *st) {
  struct stat sb;
  if (stat(opt->root, &sb) != 0) {
    fprintf(stderr, "dupfind: %s: %s\n", opt->root, strerror(errno));
    return -1;
  }
  dir_vec dirs = {0};
  if (S_ISREG(sb.st_mode)) {
    add_file(opt, out, st, opt->root, &sb);
  } else if (S_ISDIR(sb.st_mode)) {
    dir_seen(&dirs, sb.st_dev, sb.st_ino);
    walk_dir(opt, out, st, &dirs, opt->root);
  } else {
    fprintf(stderr, "dupfind: %s: not a file or directory\n", opt->root);
    free(dirs.items);
    return -1;
  }
  free(dirs.items);
  merge_hardlinks(out, st);
  return 0;
}
