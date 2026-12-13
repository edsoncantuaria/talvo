#include "dupfind.h"
#include <errno.h>
#include <libgen.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

typedef struct { const char *key, *en, *pt, *es; } msg_row;
static const msg_row MESSAGES[] = {
    {"group", "bytes", "bytes", "bytes"},
    {"copies", "copies, wasted", "cópias, desperdício",
     "copias, desperdicio"},
    {"hardlink", "hardlink, same file", "hardlink, mesmo arquivo",
     "hardlink, mismo archivo"},
    {"summary", "dupfind", "dupfind", "dupfind"},
    {"scanned", "files scanned", "arquivos varridos", "archivos revisados"},
    {"groups", "duplicate groups", "grupos duplicados",
     "grupos duplicados"},
    {"wasted", "bytes wasted", "bytes desperdiçados",
     "bytes desperdiciados"},
    {"errors", "errors", "erros", "errores"},
    {"dryrun",
     "dry-run: nothing was moved. Re-run with --apply to quarantine.",
     "simulação: nada foi movido. Rode de novo com --apply para "
     "quarentenar.",
     "simulación: nada se movió. Ejecuta de nuevo con --apply para poner "
     "en cuarentena."},
    {"would_move", "would quarantine", "quarentenaria",
     "pondría en cuarentena"},
    {"moved", "quarantined", "quarentenado", "en cuarentena"},
    {"keeping", "keeping newest", "mantendo o mais novo",
     "conservando el más nuevo"},
};

const char *msg(const options *opt, const char *key) {
  for (size_t i = 0; i < sizeof MESSAGES / sizeof MESSAGES[0]; i++) {
    if (strcmp(MESSAGES[i].key, key) == 0) {
      if (strcmp(opt->lang, "pt") == 0) return MESSAGES[i].pt;
      if (strcmp(opt->lang, "es") == 0) return MESSAGES[i].es;
      return MESSAGES[i].en;
    }
  }
  return key;
}

static void print_help(const char *lang) {
  if (strcmp(lang, "pt") == 0) {
    printf(
        "dupfind %s — eu encontro arquivos duplicados sem apagar nada.\n\n"
        "Uso: dupfind [opções] DIRETÓRIO\n\n"
        "Eu agrupo por tamanho, comparo uma amostra (início, meio e fim) e\n"
        "confirmo com SHA-256 completo. Hardlinks do mesmo arquivo não\n"
        "contam como desperdício. Links simbólicos não são seguidos, salvo\n"
        "com --follow-symlinks.\n\n"
        "Opções:\n"
        "  --json               saída JSON para programas\n"
        "  -0, --null           caminhos separados por NUL (grupo = NUL duplo)\n"
        "  --min-size N         ignoro arquivos menores que N (sufixos K M G)\n"
        "  --exclude GLOB       excluo nome ou caminho (repita a opção)\n"
        "  --threads N          threads de hash (padrão 4)\n"
        "  --follow-symlinks    sigo links simbólicos, com proteção de ciclo\n"
        "  --include-empty      incluo arquivos de 0 byte\n"
        "  --quarantine DIR     plano de quarentena (simulação, padrão)\n"
        "  --apply              executo a quarentena: movo as cópias, mantenho\n"
        "                       a mais nova e gravo manifest.tsv. Nunca apago.\n"
        "  --lang en|pt|es      idioma (ou variável LANG)\n"
        "  -h, --help           esta ajuda\n"
        "  --version            versão\n\n"
        "Saída: 0 varredura completa, 2 uso inválido, 3 erros parciais.\n",
        DUPFIND_VERSION);
  } else if (strcmp(lang, "es") == 0) {
    printf(
        "dupfind %s — encuentro archivos duplicados sin borrar nada.\n\n"
        "Uso: dupfind [opciones] DIRECTORIO\n\n"
        "Agrupo por tamaño, comparo una muestra (inicio, medio y fin) y\n"
        "confirmo con SHA-256 completo. Los hardlinks del mismo archivo no\n"
        "cuentan como desperdicio. No sigo enlaces simbólicos salvo con\n"
        "--follow-symlinks.\n\n"
        "Opciones:\n"
        "  --json               salida JSON para programas\n"
        "  -0, --null           rutas separadas por NUL (grupo = NUL doble)\n"
        "  --min-size N         ignoro archivos menores que N (sufijos K M G)\n"
        "  --exclude GLOB       excluyo nombre o ruta (repite la opción)\n"
        "  --threads N          hilos de hash (defecto 4)\n"
        "  --follow-symlinks    sigo enlaces simbólicos, con protección\n"
        "  --include-empty      incluyo archivos de 0 bytes\n"
        "  --quarantine DIR     plan de cuarentena (simulación, defecto)\n"
        "  --apply              ejecuto la cuarentena: muevo las copias,\n"
        "                       conservo la más nueva y escribo manifest.tsv.\n"
        "                       Nunca borro.\n"
        "  --lang en|pt|es      idioma (o variable LANG)\n"
        "  -h, --help           esta ayuda\n"
        "  --version            versión\n\n"
        "Salida: 0 revisión completa, 2 uso inválido, 3 errores parciales.\n",
        DUPFIND_VERSION);
  } else {
    printf(
        "dupfind %s — I find duplicate files without deleting anything.\n\n"
        "Usage: dupfind [options] DIRECTORY\n\n"
        "I group by size, compare a sample (head, middle, tail) and confirm\n"
        "with a full SHA-256. Hardlinks of the same file never count as\n"
        "waste. Symlinks are not followed unless --follow-symlinks is set.\n\n"
        "Options:\n"
        "  --json               JSON output for programs\n"
        "  -0, --null           NUL-separated paths (group = double NUL)\n"
        "  --min-size N         skip files smaller than N (K M G suffixes)\n"
        "  --exclude GLOB       exclude name or path (repeatable)\n"
        "  --threads N          hashing threads (default 4)\n"
        "  --follow-symlinks    follow symlinks, with cycle protection\n"
        "  --include-empty      include 0-byte files\n"
        "  --quarantine DIR     quarantine plan (dry-run, the default)\n"
        "  --apply              run the quarantine: move copies, keep the\n"
        "                       newest, write manifest.tsv. I never delete.\n"
        "  --lang en|pt|es      language (or the LANG variable)\n"
        "  -h, --help           this help\n"
        "  --version            version\n\n"
        "Exit: 0 scan complete, 2 usage error, 3 partial errors.\n",
        DUPFIND_VERSION);
  }
}

static long long parse_size(const char *s, int *ok) {
  char *end = NULL;
  errno = 0;
  long long v = strtoll(s, &end, 10);
  *ok = errno == 0 && end != s && v >= 0;
  if (!*ok) return 0;
  if (*end) {
    long long mult = 0;
    if (*end == 'K' || *end == 'k') mult = 1024;
    else if (*end == 'M' || *end == 'm') mult = 1024LL * 1024;
    else if (*end == 'G' || *end == 'g') mult = 1024LL * 1024 * 1024;
    if (!mult || end[1] != '\0') { *ok = 0; return 0; }
    v *= mult;
  }
  return v;
}

static int mkdir_p(const char *path) {
  char *tmp = xstrdup(path);
  for (char *p = tmp + 1; *p; p++) {
    if (*p == '/') {
      *p = '\0';
      mkdir(tmp, 0755);
      *p = '/';
    }
  }
  int rc = mkdir(tmp, 0755);
  int saved = errno;
  free(tmp);
  if (rc != 0 && saved != EEXIST) { errno = saved; return -1; }
  return 0;
}

static int move_file(const char *src, const char *dst) {
  if (rename(src, dst) == 0) return 0;
  if (errno != EXDEV) return -1;
  FILE *in = fopen(src, "rb");
  if (!in) return -1;
  FILE *out = fopen(dst, "wx");
  if (!out) { fclose(in); return -1; }
  char buf[131072];
  size_t n;
  int rc = 0;
  while ((n = fread(buf, 1, sizeof buf, in)) > 0)
    if (fwrite(buf, 1, n, out) != n) { rc = -1; break; }
  if (ferror(in)) rc = -1;
  fclose(in);
  if (fclose(out) != 0) rc = -1;
  if (rc != 0) { unlink(dst); return -1; }
  return unlink(src);
}

/* Quarantine keeps the newest copy in place and moves the rest under
   DIR/<sha256-prefix>/<name>, never overwriting, with a manifest. */
static int run_quarantine(const options *opt, const group_vec *groups) {
  int failures = 0;
  FILE *manifest = NULL;
  if (opt->apply) {
    if (mkdir_p(opt->quarantine_dir) != 0) {
      fprintf(stderr, "dupfind: %s: %s\n", opt->quarantine_dir,
              strerror(errno));
      return 1;
    }
    char *mpath = path_join(opt->quarantine_dir, "manifest.tsv");
    manifest = fopen(mpath, "a");
    free(mpath);
    if (!manifest) {
      fprintf(stderr, "dupfind: manifest: %s\n", strerror(errno));
      return 1;
    }
  }
  for (size_t i = 0; i < groups->len; i++) {
    const dup_group *g = &groups->items[i];
    const file_ent *keep = g->files[0];
    for (size_t j = 1; j < g->len; j++)
      if (g->files[j]->mtime > keep->mtime) keep = g->files[j];
    printf("%s: %s\n", msg(opt, "keeping"), keep->path);
    for (size_t j = 0; j < g->len; j++) {
      const file_ent *f = g->files[j];
      if (f == keep) continue;
      char sub[16];
      snprintf(sub, sizeof sub, "%.12s", g->sha256);
      char *dir = path_join(opt->quarantine_dir, sub);
      const char *base = strrchr(f->path, '/');
      base = base ? base + 1 : f->path;
      char *dst = path_join(dir, base);
      if (!opt->apply) {
        printf("%s: %s -> %s\n", msg(opt, "would_move"), f->path, dst);
      } else {
        if (mkdir_p(dir) != 0) {
          fprintf(stderr, "dupfind: %s: %s\n", dir, strerror(errno));
          failures++;
        } else {
          /* never overwrite: suffix until free */
          int attempt = 0;
          struct stat sb;
          char *candidate = xstrdup(dst);
          while (lstat(candidate, &sb) == 0) {
            free(candidate);
            char numbered[4096];
            snprintf(numbered, sizeof numbered, "%s.%d", dst, ++attempt);
            candidate = xstrdup(numbered);
          }
          if (move_file(f->path, candidate) != 0) {
            fprintf(stderr, "dupfind: %s: %s\n", f->path, strerror(errno));
            failures++;
          } else {
            printf("%s: %s -> %s\n", msg(opt, "moved"), f->path, candidate);
            fprintf(manifest, "%s\t%s\t%s\n", g->sha256, f->path, candidate);
          }
          free(candidate);
        }
      }
      free(dst);
      free(dir);
    }
  }
  if (manifest) fclose(manifest);
  if (!opt->apply) fprintf(stderr, "%s\n", msg(opt, "dryrun"));
  return failures ? 1 : 0;
}

int main(int argc, char **argv) {
  options opt;
  memset(&opt, 0, sizeof opt);
  opt.threads = 4;
  const char *lang_env = getenv("LANG");
  opt.lang = "en";
  if (lang_env && strncmp(lang_env, "pt", 2) == 0) opt.lang = "pt";
  if (lang_env && strncmp(lang_env, "es", 2) == 0) opt.lang = "es";
  const char *excludes[64];
  opt.excludes = excludes;

  for (int i = 1; i < argc; i++) {
    const char *a = argv[i];
    if (strcmp(a, "-h") == 0 || strcmp(a, "--help") == 0) {
      /* honor a --lang anywhere for help */
      for (int j = 1; j + 1 < argc; j++)
        if (strcmp(argv[j], "--lang") == 0) opt.lang = argv[j + 1];
      print_help(opt.lang);
      return 0;
    } else if (strcmp(a, "--version") == 0) {
      printf("dupfind %s\n", DUPFIND_VERSION);
      return 0;
    } else if (strcmp(a, "--json") == 0) opt.json = 1;
    else if (strcmp(a, "-0") == 0 || strcmp(a, "--null") == 0)
      opt.null_sep = 1;
    else if (strcmp(a, "--follow-symlinks") == 0) opt.follow_symlinks = 1;
    else if (strcmp(a, "--include-empty") == 0) opt.include_empty = 1;
    else if (strcmp(a, "--apply") == 0) opt.apply = 1;
    else if (strcmp(a, "--dry-run") == 0) opt.apply = 0;
    else if (strcmp(a, "--min-size") == 0 && i + 1 < argc) {
      int ok;
      opt.min_size = parse_size(argv[++i], &ok);
      if (!ok) { fprintf(stderr, "dupfind: --min-size invalid\n"); return 2; }
    } else if (strcmp(a, "--exclude") == 0 && i + 1 < argc) {
      if (opt.n_excludes >= 64) {
        fprintf(stderr, "dupfind: too many --exclude\n");
        return 2;
      }
      excludes[opt.n_excludes++] = argv[++i];
    } else if (strcmp(a, "--threads") == 0 && i + 1 < argc) {
      opt.threads = atoi(argv[++i]);
      if (opt.threads < 1 || opt.threads > 64) {
        fprintf(stderr, "dupfind: --threads must be 1..64\n");
        return 2;
      }
    } else if (strcmp(a, "--quarantine") == 0 && i + 1 < argc) {
      opt.quarantine_dir = argv[++i];
    } else if (strcmp(a, "--lang") == 0 && i + 1 < argc) {
      opt.lang = argv[++i];
      if (strcmp(opt.lang, "en") != 0 && strcmp(opt.lang, "pt") != 0 &&
          strcmp(opt.lang, "es") != 0) {
        fprintf(stderr, "dupfind: --lang must be en, pt or es\n");
        return 2;
      }
    } else if (a[0] == '-' && a[1] != '\0') {
      fprintf(stderr, "dupfind: unknown option %s\n", a);
      return 2;
    } else if (!opt.root) {
      opt.root = a;
    } else {
      fprintf(stderr, "dupfind: one directory at a time\n");
      return 2;
    }
  }
  if (!opt.root) { print_help(opt.lang); return 2; }
  if (opt.apply && !opt.quarantine_dir) {
    fprintf(stderr, "dupfind: --apply needs --quarantine DIR\n");
    return 2;
  }

  file_vec files = {0};
  stats st = {0};
  if (walk_collect(&opt, &files, &st) != 0) {
    file_vec_free(&files);
    return 3;
  }
  if (hash_candidates(&opt, &files, &st) != 0) {
    file_vec_free(&files);
    return 3;
  }
  group_vec groups = {0};
  if (build_groups(&files, &groups) != 0) {
    group_vec_free(&groups);
    file_vec_free(&files);
    return 3;
  }
  int rc = st.errors > 0 ? 3 : 0;
  if (opt.quarantine_dir) {
    if (run_quarantine(&opt, &groups) != 0) rc = 3;
  } else if (opt.json) {
    report_json(&opt, &groups, &st);
  } else {
    report_text(&opt, &groups, &st);
  }
  group_vec_free(&groups);
  file_vec_free(&files);
  return rc;
}
