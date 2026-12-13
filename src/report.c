#include "dupfind.h"
#include <stdio.h>
#include <string.h>

long long groups_wasted(const group_vec *groups) {
  long long total = 0;
  for (size_t i = 0; i < groups->len; i++)
    total += (long long)groups->items[i].size *
             (long long)(groups->items[i].len - 1);
  return total;
}

void report_text(const options *opt, const group_vec *groups,
                 const stats *st) {
  for (size_t i = 0; i < groups->len; i++) {
    const dup_group *g = &groups->items[i];
    if (opt->null_sep) {
      for (size_t j = 0; j < g->len; j++) {
        fputs(g->files[j]->path, stdout);
        fputc('\0', stdout);
      }
      fputc('\0', stdout);
      continue;
    }
    printf("%s %lld %s %zu %s %lld\n", msg(opt, "group"),
           (long long)g->size, g->sha256, g->len, msg(opt, "copies"),
           (long long)g->size * (long long)(g->len - 1));
    for (size_t j = 0; j < g->len; j++) {
      printf("  %s\n", g->files[j]->path);
      for (size_t a = 0; a < g->files[j]->n_aliases; a++)
        printf("  %s (%s)\n", g->files[j]->aliases[a], msg(opt, "hardlink"));
    }
    if (i + 1 < groups->len) printf("\n");
  }
  if (!opt->null_sep) {
    fprintf(stderr, "%s: %lld %s, %zu %s, %lld %s, %lld %s\n",
            msg(opt, "summary"), st->scanned, msg(opt, "scanned"),
            groups->len, msg(opt, "groups"), groups_wasted(groups),
            msg(opt, "wasted"), st->errors, msg(opt, "errors"));
  }
}

static void json_escape(const char *s) {
  fputc('"', stdout);
  for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
    switch (*p) {
    case '"': fputs("\\\"", stdout); break;
    case '\\': fputs("\\\\", stdout); break;
    case '\n': fputs("\\n", stdout); break;
    case '\r': fputs("\\r", stdout); break;
    case '\t': fputs("\\t", stdout); break;
    default:
      if (*p < 0x20) printf("\\u%04x", *p);
      else fputc(*p, stdout);
    }
  }
  fputc('"', stdout);
}

void report_json(const options *opt, const group_vec *groups,
                 const stats *st) {
  printf("{\"tool\":\"dupfind\",\"version\":\"%s\",\"root\":",
         DUPFIND_VERSION);
  json_escape(opt->root);
  printf(",\"scanned\":%lld,\"skippedLinks\":%lld,\"skippedOther\":%lld,"
         "\"hardlinkAliases\":%lld,\"errors\":%lld,\"groups\":[",
         st->scanned, st->skipped_links, st->skipped_other,
         st->hardlink_aliases, st->errors);
  for (size_t i = 0; i < groups->len; i++) {
    const dup_group *g = &groups->items[i];
    if (i) printf(",");
    printf("{\"size\":%lld,\"sha256\":\"%s\",\"copies\":%zu,"
           "\"wastedBytes\":%lld,\"files\":[",
           (long long)g->size, g->sha256, g->len,
           (long long)g->size * (long long)(g->len - 1));
    for (size_t j = 0; j < g->len; j++) {
      const file_ent *f = g->files[j];
      if (j) printf(",");
      printf("{\"path\":");
      json_escape(f->path);
      printf(",\"mtime\":%lld,\"inode\":%lld,\"hardlinks\":[",
             (long long)f->mtime, (long long)f->ino);
      for (size_t a = 0; a < f->n_aliases; a++) {
        if (a) printf(",");
        json_escape(f->aliases[a]);
      }
      printf("]}");
    }
    printf("]}");
  }
  printf("],\"totals\":{\"groups\":%zu,\"wastedBytes\":%lld}}\n",
         groups->len, groups_wasted(groups));
}
