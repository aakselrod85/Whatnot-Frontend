// A show is named by its date and whether it is the day or the night show, e.g. "12/1 Night", not by its Whatnot
// title. Day starts at 5:00 and night at 17:00, Central time; a show starting after midnight belongs to the night
// before. Keep in step with showLabel in mobwebapp/web/app/(app)/shows/bits.tsx.
const NIGHT_ENDS_HOUR = 5
const parts = new Intl.DateTimeFormat('en-US', {timeZone: 'America/Chicago', month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23'})

export function showLabel(at: number | string | Date): string {
    const shifted = new Date(new Date(at).getTime() - NIGHT_ENDS_HOUR * 3600_000)
    if (isNaN(shifted.getTime())) return ''
    const p = Object.fromEntries(parts.formatToParts(shifted).map((x) => [x.type, x.value]))
    return `${p.month}/${p.day} ${Number(p.hour) < 12 ? 'Day' : 'Night'}`
}
