// Builds the sounds away from the game's own thread and hands them over one by one; null means finished.
import { makeAll } from './voices.js'
onmessage = ({ data: sr }) => { for (const s of makeAll(sr)) postMessage(s, [s[1].buffer]); postMessage(null) }
