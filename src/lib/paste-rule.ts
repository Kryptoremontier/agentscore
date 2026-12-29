/**
 * What happens to an address a person left ticked after pasting a config (Etap 17, run B).
 *
 * Run A stopped such an address at our server unless it was on our own list: a private package's
 * name is an address too. Run B's config check exists to say what a server's registry warns about,
 * and a registry can only be asked by name. So: nothing leaves the browser before the second button,
 * an unticked address is in no request, and a ticked one goes to AgentScore, which asks npm, PyPI,
 * GitHub and OSV about it. The sentence beside the ticks says exactly that.
 *
 * `false` brings run A's rule back in one place: ticked addresses that are not on our list are then
 * passed on to nobody, and the map's panel asks "Look it up" for each (lib/map-data.ts).
 */
export const PASTED_ASKS_REGISTRIES: boolean = true
