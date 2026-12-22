/**
 * Version of a build: its time in base 36, so newer builds compare as newer. The site uses the
 * clock. `SOURCE_DATE_EPOCH` (seconds, set by the desktop CI to the commit date) fixes it, and the
 * same commit then always gives the same files.
 */
export function buildVersion(epoch = process.env.SOURCE_DATE_EPOCH, now = Date.now()) {
    if (!epoch) return now.toString(36)
    if (!/^[1-9]\d{0,10}$/.test(epoch)) throw Error(`Invalid SOURCE_DATE_EPOCH: ${epoch}`)
    return (Number(epoch) * 1000).toString(36)
}
