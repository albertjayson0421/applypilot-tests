// Runs the cases of a test file at the same time, all in this one process: most of them only wait for something, each with its own panel and
// page. Their checks are printed in the order of the cases. Returns how many checks failed.
module.exports = async (cases) => {
  const done = await Promise.all(cases.map(async (run) => {
    const out = [];
    try {
      await run((c, n) => out.push((c ? 'PASS ' : 'FAIL ') + n), (...x) => out.push(x.join(' ')));
    } catch (e) {
      out.push('FAIL ERR ' + String(e.stack || e).split('\n').slice(0, 3).join(' '));
    }
    return out;
  }));
  for (const line of done.flat()) console.log(line);
  return done.flat().filter((x) => x.startsWith('FAIL ')).length;
};
