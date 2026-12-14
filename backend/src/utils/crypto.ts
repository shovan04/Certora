/** Hex encoding and hashing for visitor secrets. Only hashes are stored. */

const hex = (bytes: Uint8Array): string =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export const randomToken = (): string =>
  hex(crypto.getRandomValues(new Uint8Array(32)));

export const sha256 = async (text: string): Promise<string> => {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return hex(new Uint8Array(buf));
};
