CC ?= cc
CFLAGS ?= -O2 -g
CPPFLAGS ?=
WARN = -Wall -Wextra -Wpedantic -Wshadow -Wconversion
STD = -std=c11 -D_POSIX_C_SOURCE=200809L
LDLIBS = -pthread
PREFIX ?= /usr/local
BINDIR ?= $(PREFIX)/bin

SRC = src/main.c src/walk.c src/hash.c src/report.c src/sha256.c
OBJ = $(SRC:.c=.o)

all: dupfind

dupfind: $(OBJ)
	$(CC) $(CFLAGS) $(OBJ) -o $@ $(LDLIBS)

src/%.o: src/%.c src/dupfind.h src/sha256.h
	$(CC) $(STD) $(WARN) $(CPPFLAGS) $(CFLAGS) -c $< -o $@

tests/test_sha256: tests/test_sha256.c src/sha256.c src/sha256.h
	$(CC) $(STD) $(WARN) $(CPPFLAGS) $(CFLAGS) tests/test_sha256.c src/sha256.c -o $@

test: dupfind tests/test_sha256
	./tests/test_sha256
	sh t/run.sh ./dupfind

check: test

check-asan:
	$(MAKE) clean
	$(MAKE) CFLAGS="-O1 -g -fsanitize=address,undefined" test

install: dupfind
	mkdir -p $(DESTDIR)$(BINDIR)
	cp dupfind $(DESTDIR)$(BINDIR)/dupfind

dist: clean
	mkdir -p dist
	tar czf dist/dupfind-1.0.0.tar.gz Makefile README.md README.pt-BR.md \
		README.es.md LICENSE CHANGELOG.md src t tests docs

clean:
	rm -f $(OBJ) dupfind tests/test_sha256

.PHONY: all test check check-asan install dist clean
