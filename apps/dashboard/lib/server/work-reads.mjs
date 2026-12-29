// The reads of the Work page. No Next.js here, so the unit tests can run it.
import { buildView, readReport } from '../../../../src/http/view.mjs';

/**
 * The jobs, and the ones that the last check found quiet. The report only adds to the page. When it
 * cannot be read, the jobs still show and `quietUnknown` is true.
 */
export async function readWork(redis, space, now) {
  const [view, stale] = await Promise.all([
    buildView(redis, space, 'jobs', {}, now),
    readReport(redis, space).then((report) => report.stale.map((x) => x?.job), () => null),
  ]);
  return { jobs: view?.jobs, stale: stale ?? [], quietUnknown: stale === null };
}
