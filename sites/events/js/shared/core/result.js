/**
 * Every operation the page (and later the agent) calls returns one of these:
 *   {ok: true, ...data}        it worked
 *   {ok: false, errors}        it refused and changed nothing; errors maps a field to a message
 */
export function ok(data = {}) {
  return { ok: true, ...data };
}

export function fail(errors) {
  return { ok: false, errors };
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

/** The first message of a failed result, for one-line displays. */
export function firstError(result) {
  return result.ok ? "" : Object.values(result.errors)[0];
}
