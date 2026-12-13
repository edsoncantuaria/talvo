#include "dupfind.h"
#include "sha256.h"
#include <errno.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define SAMPLE_CHUNK 65536
#define IO_BUF 131072

static int read_at(FILE *f, off_t off, uint8_t *buf, size_t want,
                   sha256_ctx *ctx) {
  if (fseeko(f, off, SEEK_SET) != 0) return -1;
  size_t got = fread(buf, 1, want, f);
  if (got < want && ferror(f)) return -1;
  sha256_update(ctx, buf, got);
  return 0;
}

/* Fast sample: head + middle + tail. Only same-size files reach this, and
   only same-sample files pay for the full hash. */
static int sample_hash(file_ent *ent) {
  FILE *f = fopen(ent->path, "rb");
  if (!f) return -1;
  sha256_ctx ctx;
  sha256_init(&ctx);
  char sizebuf[32];
  int n = snprintf(sizebuf, sizeof sizebuf, "%lld:", (long long)ent->size);
  sha256_update(&ctx, (const uint8_t *)sizebuf, (size_t)n);
  uint8_t *buf = malloc(SAMPLE_CHUNK);
  if (!buf) { fclose(f); return -1; }
  int rc = 0;
  if (ent->size <= SAMPLE_CHUNK * 3) {
    size_t got;
    while ((got = fread(buf, 1, SAMPLE_CHUNK, f)) > 0)
      sha256_update(&ctx, buf, got);
    if (ferror(f)) rc = -1;
  } else {
    off_t mid = ent->size / 2 - SAMPLE_CHUNK / 2;
    off_t tail = ent->size - SAMPLE_CHUNK;
    if (read_at(f, 0, buf, SAMPLE_CHUNK, &ctx) != 0 ||
        read_at(f, mid, buf, SAMPLE_CHUNK, &ctx) != 0 ||
        read_at(f, tail, buf, SAMPLE_CHUNK, &ctx) != 0)
      rc = -1;
  }
  free(buf);
  fclose(f);
  if (rc != 0) return -1;
  uint8_t digest[32];
  sha256_final(&ctx, digest);
  sha256_hex(digest, ent->sample);
  return 0;
}

static int full_hash(file_ent *ent) {
  FILE *f = fopen(ent->path, "rb");
  if (!f) return -1;
  sha256_ctx ctx;
  sha256_init(&ctx);
  uint8_t *buf = malloc(IO_BUF);
  if (!buf) { fclose(f); return -1; }
  size_t got;
  while ((got = fread(buf, 1, IO_BUF, f)) > 0)
    sha256_update(&ctx, buf, got);
  int rc = ferror(f) ? -1 : 0;
  free(buf);
  fclose(f);
  if (rc != 0) return -1;
  uint8_t digest[32];
  sha256_final(&ctx, digest);
  sha256_hex(digest, ent->full);
  return 0;
}

typedef struct {
  file_ent **tasks;
  size_t len;
  size_t next;
  int phase; /* 0 sample, 1 full */
  pthread_mutex_t lock;
} pool;

static void *worker(void *arg) {
  pool *p = arg;
  for (;;) {
    pthread_mutex_lock(&p->lock);
    size_t i = p->next++;
    pthread_mutex_unlock(&p->lock);
    if (i >= p->len) return NULL;
    file_ent *ent = p->tasks[i];
    int rc = p->phase == 0 ? sample_hash(ent) : full_hash(ent);
    if (rc != 0) {
      ent->hash_error = 1;
      fprintf(stderr, "dupfind: %s: %s\n", ent->path, strerror(errno));
    }
  }
}

static void run_phase(const options *opt, file_ent **tasks, size_t len,
                      int phase) {
  if (len == 0) return;
  int nthreads = opt->threads;
  if (nthreads < 1) nthreads = 1;
  if (nthreads > 64) nthreads = 64;
  if ((size_t)nthreads > len) nthreads = (int)len;
  pool p = {tasks, len, 0, phase, PTHREAD_MUTEX_INITIALIZER};
  if (nthreads == 1) { worker(&p); return; }
  pthread_t *tid = malloc((size_t)nthreads * sizeof *tid);
  if (!tid) { worker(&p); return; }
  int started = 0;
  for (int i = 0; i < nthreads; i++) {
    if (pthread_create(&tid[i], NULL, worker, &p) != 0) break;
    started++;
  }
  if (started == 0) worker(&p);
  for (int i = 0; i < started; i++) pthread_join(tid[i], NULL);
  free(tid);
}

static int cmp_size(const void *a, const void *b) {
  const file_ent *fa = *(file_ent *const *)a;
  const file_ent *fb = *(file_ent *const *)b;
  if (fa->size != fb->size) return fa->size < fb->size ? -1 : 1;
  return strcmp(fa->path, fb->path);
}

static int cmp_sample(const void *a, const void *b) {
  const file_ent *fa = *(file_ent *const *)a;
  const file_ent *fb = *(file_ent *const *)b;
  if (fa->size != fb->size) return fa->size < fb->size ? -1 : 1;
  int c = strcmp(fa->sample, fb->sample);
  return c ? c : strcmp(fa->path, fb->path);
}

/* size groups -> sample hash -> full SHA-256. Files with a unique size are
   never opened. */
int hash_candidates(const options *opt, file_vec *files, stats *st) {
  if (files->len < 2) return 0;
  file_ent **ptrs = malloc(files->len * sizeof *ptrs);
  if (!ptrs) return -1;
  for (size_t i = 0; i < files->len; i++) ptrs[i] = &files->items[i];
  qsort(ptrs, files->len, sizeof *ptrs, cmp_size);

  file_ent **cand = malloc(files->len * sizeof *cand);
  if (!cand) { free(ptrs); return -1; }
  size_t n_cand = 0;
  for (size_t i = 0; i < files->len;) {
    size_t j = i + 1;
    while (j < files->len && ptrs[j]->size == ptrs[i]->size) j++;
    if (j - i > 1)
      for (size_t k = i; k < j; k++) cand[n_cand++] = ptrs[k];
    i = j;
  }
  run_phase(opt, cand, n_cand, 0);

  /* keep only same size+sample runs for the full hash */
  qsort(cand, n_cand, sizeof *cand, cmp_sample);
  size_t n_full = 0;
  for (size_t i = 0; i < n_cand;) {
    size_t j = i + 1;
    while (j < n_cand && cand[j]->size == cand[i]->size &&
           strcmp(cand[j]->sample, cand[i]->sample) == 0)
      j++;
    if (j - i > 1)
      for (size_t k = i; k < j; k++)
        if (!cand[k]->hash_error) cand[n_full++] = cand[k];
    i = j;
  }
  run_phase(opt, cand, n_full, 1);
  for (size_t i = 0; i < files->len; i++)
    if (files->items[i].hash_error) st->errors++;
  free(cand);
  free(ptrs);
  return 0;
}

static int cmp_full(const void *a, const void *b) {
  const file_ent *fa = *(file_ent *const *)a;
  const file_ent *fb = *(file_ent *const *)b;
  if (fa->size != fb->size) return fa->size > fb->size ? -1 : 1;
  int c = strcmp(fa->full, fb->full);
  return c ? c : strcmp(fa->path, fb->path);
}

int build_groups(file_vec *files, group_vec *out) {
  file_ent **ptrs = malloc((files->len ? files->len : 1) * sizeof *ptrs);
  if (!ptrs) return -1;
  size_t n = 0;
  for (size_t i = 0; i < files->len; i++)
    if (files->items[i].full[0] && !files->items[i].hash_error)
      ptrs[n++] = &files->items[i];
  qsort(ptrs, n, sizeof *ptrs, cmp_full);
  for (size_t i = 0; i < n;) {
    size_t j = i + 1;
    while (j < n && ptrs[j]->size == ptrs[i]->size &&
           strcmp(ptrs[j]->full, ptrs[i]->full) == 0)
      j++;
    if (j - i > 1) {
      if (out->len == out->cap) {
        out->cap = out->cap ? out->cap * 2 : 64;
        out->items = realloc(out->items, out->cap * sizeof *out->items);
        if (!out->items) { free(ptrs); return -1; }
      }
      dup_group *g = &out->items[out->len++];
      g->len = j - i;
      g->size = ptrs[i]->size;
      g->sha256 = ptrs[i]->full;
      g->files = malloc(g->len * sizeof *g->files);
      if (!g->files) { free(ptrs); return -1; }
      memcpy(g->files, ptrs + i, g->len * sizeof *g->files);
    }
    i = j;
  }
  free(ptrs);
  return 0;
}

void group_vec_free(group_vec *v) {
  for (size_t i = 0; i < v->len; i++) free(v->items[i].files);
  free(v->items);
  v->items = NULL; v->len = v->cap = 0;
}
