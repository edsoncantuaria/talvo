#include "../src/sha256.h"
#include <stdio.h>
#include <string.h>

static int check(const char *input, const char *expected) {
  sha256_ctx ctx;
  sha256_init(&ctx);
  sha256_update(&ctx, (const uint8_t *)input, strlen(input));
  uint8_t digest[32];
  sha256_final(&ctx, digest);
  char hex[65];
  sha256_hex(digest, hex);
  if (strcmp(hex, expected) != 0) {
    fprintf(stderr, "FAIL sha256(%s) = %s, want %s\n", input, hex, expected);
    return 1;
  }
  return 0;
}

int main(void) {
  int fails = 0;
  fails += check("", "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  fails += check("abc", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  /* streaming in odd chunks must match the one-shot digest */
  sha256_ctx ctx;
  sha256_init(&ctx);
  const char *msg = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
  for (size_t i = 0; msg[i]; i++)
    sha256_update(&ctx, (const uint8_t *)msg + i, 1);
  uint8_t digest[32];
  sha256_final(&ctx, digest);
  char hex[65];
  sha256_hex(digest, hex);
  if (strcmp(hex, "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1") != 0) {
    fprintf(stderr, "FAIL streaming sha256 = %s\n", hex);
    fails++;
  }
  if (fails == 0) printf("test_sha256: ok\n");
  return fails ? 1 : 0;
}
