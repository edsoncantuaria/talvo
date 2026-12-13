#ifndef TALVO_DUPFIND_H
#define TALVO_DUPFIND_H
#define _POSIX_C_SOURCE 200809L
#include <stddef.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <time.h>

#define DUPFIND_VERSION "1.0.0"

typedef struct {
  char *path;
  off_t size;
  time_t mtime;
  dev_t dev;
  ino_t ino;
  char sample[65];
  char full[65];
  int hash_error;
  char **aliases; /* other paths of the same inode (hardlinks) */
  size_t n_aliases;
  size_t cap_aliases;
} file_ent;

typedef struct {
  file_ent *items;
  size_t len;
  size_t cap;
} file_vec;

typedef struct {
  const char *root;
  long long min_size;
  int include_empty;
  int follow_symlinks;
  int json;
  int null_sep;
  int apply;
  const char *quarantine_dir;
  int threads;
  const char **excludes;
  size_t n_excludes;
  const char *lang; /* en, pt, es */
} options;

typedef struct {
  long long scanned;
  long long skipped_links;
  long long skipped_other;
  long long errors;
  long long hardlink_aliases;
} stats;

typedef struct {
  file_ent **files;
  size_t len;
  off_t size;
  const char *sha256;
} dup_group;

typedef struct {
  dup_group *items;
  size_t len;
  size_t cap;
} group_vec;

/* walk.c */
int walk_collect(const options *opt, file_vec *out, stats *st);
void file_vec_free(file_vec *v);
char *xstrdup(const char *s);
char *path_join(const char *a, const char *b);

/* hash.c */
int hash_candidates(const options *opt, file_vec *files, stats *st);
int build_groups(file_vec *files, group_vec *out);
void group_vec_free(group_vec *v);

/* report.c */
void report_text(const options *opt, const group_vec *groups, const stats *st);
void report_json(const options *opt, const group_vec *groups, const stats *st);
long long groups_wasted(const group_vec *groups);

/* main.c helpers shared with report */
const char *msg(const options *opt, const char *key);

#endif
