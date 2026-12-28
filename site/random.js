// MT19937 with the integer seed, 53-bit floats and rejection sampling used by
// Python's random.Random. This keeps saved fleet seeds useful across runtimes.
export function sequence(seed) {
  if (!Number.isSafeInteger(seed)) throw Error("Use a whole number for seed");
  const words = [Math.abs(seed) >>> 0];
  if (Math.abs(seed) >= 2 ** 32)
    words.push(Math.floor(Math.abs(seed) / 2 ** 32));
  const state = new Uint32Array(624);
  const mix = (v, k) => Math.imul(v ^ (v >>> 30), k);
  state[0] = 19650218;
  for (let i = 1; i < 624; i++) state[i] = mix(state[i - 1], 1812433253) + i;
  let i = 1;
  for (let j = 0; j < 1247; j++) {
    const first = j < 624;
    state[i] =
      (state[i] ^ mix(state[i - 1], first ? 1664525 : 1566083941)) +
      (first ? words[j % words.length] + (j % words.length) : -i);
    if (++i === 624) {
      state[0] = state[623];
      i = 1;
    }
  }
  state[0] = 0x80000000;
  let cursor = 624;
  function word() {
    if (cursor === 624) {
      for (let j = 0; j < 624; j++) {
        const pair =
          (state[j] & 0x80000000) | (state[(j + 1) % 624] & 0x7fffffff);
        state[j] =
          state[(j + 397) % 624] ^ (pair >>> 1) ^ (pair & 1 ? 0x9908b0df : 0);
      }
      cursor = 0;
    }
    let n = state[cursor++];
    n ^= n >>> 11;
    n ^= (n << 7) & 0x9d2c5680;
    n ^= (n << 15) & 0xefc60000;
    return (n ^ (n >>> 18)) >>> 0;
  }
  function below(n) {
    let v;
    do {
      v = word() >>> Math.clz32(n);
    } while (v >= n);
    return v;
  }
  return {
    below,
    random: () => ((word() >>> 5) * 67108864 + (word() >>> 6)) / 2 ** 53,
  };
}
