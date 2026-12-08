// The venue's page object. index.html loads this module, and site-actions.js and site.js
// import it by the same URL, so they share one page.
import { VENUE } from "./venue-data.js";
import { VenuePage } from "../../../shared/venue-page.js";

export const App = VenuePage.boot(VENUE, new URL("../index.html", import.meta.url).href);
