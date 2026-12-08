// Shared page logic for every Access Day venue site.
//
// Each venue folder keeps its own facts in js/venue-data.js and calls VenuePage.boot()
// from js/venue.js. The page's own buttons and the assistant's website_* tools call the
// same methods here, so both follow one set of rules.

/**
 * The access topics every venue describes, in page order. The keys are the values the
 * show_access_topic action accepts.
 */
export const TOPICS = [
  "arrival",
  "entrance",
  "getting_around",
  "toilets",
  "seating_and_rest",
  "sensory",
  "hearing",
  "sight",
  "assistance",
];

/**
 * Days of the week, in the order the opening hours are listed.
 */
export const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * One venue's page: its access facts, what the page shows, and the operations the
 * visitor and the assistant share.
 */
export class VenuePage {
  /**
   * :param data: The venue's facts from venue-data.js.
   * :param pageUrl: The address of the venue's own page, for links in results.
   */
  constructor(data, pageUrl) {
    this.data = data;
    this.pageUrl = pageUrl;
    this.shownTopic = null;
  }

  /**
   * Create the page object, and render it when the page has a venue root element.
   * In Node tests and in the action bridge there is no page, so nothing renders.
   *
   * :param data: The venue's facts.
   * :param pageUrl: The address of the venue's own page.
   * :return: The App object that site-actions.js and site.js import, with App.page.
   */
  static boot(data, pageUrl) {
    const page = new VenuePage(data, pageUrl);
    if (typeof document !== "undefined" && document.querySelector("#venue-root")) {
      page.render();
    }
    return { page: page };
  }

  /**
   * Return everything the venue publishes about access, as plain JSON. This is the same
   * for every visitor: the page holds no one's personal data.
   *
   * :return: A copy of the venue's facts, with its page link and the topic on show.
   */
  getState() {
    const data = this.data;
    return structuredClone({
      venue: {
        id: data.id,
        name: data.name,
        kind: data.kind,
        address: data.address,
        phone: data.phone,
        email: data.email,
        page: this.pageUrl,
        opening_hours: data.hours,
        quiet_times: data.quietTimes,
        typical_visit_minutes: data.typicalVisitMinutes,
        facts_last_checked: data.lastChecked,
      },
      access: Object.fromEntries(TOPICS.map((key) => [key, data.topics[key]])),
      known_barriers: data.barriers,
      cannot_do_here: data.cannotDo,
      topic_on_show: this.shownTopic,
    });
  }

  /**
   * Open one access topic on the page and scroll to it, so the visitor sees the facts.
   *
   * :param topic: One of TOPICS, or "barriers".
   * :return: {ok: true, topic, title, facts} or {ok: false, reason, field}.
   */
  showTopic(topic) {
    const known = TOPICS.includes(topic) || topic === "barriers";
    if (!known) {
      return { ok: false, reason: `There is no "${topic}" section on this page.`, field: "topic" };
    }
    this.shownTopic = topic;
    if (typeof document !== "undefined" && document.querySelector("#venue-root")) {
      this.highlight(topic);
    }
    const section = topic === "barriers"
      ? { title: "Known barriers", facts: this.data.barriers }
      : this.data.topics[topic];
    return { ok: true, topic: topic, title: section.title, facts: structuredClone(section.facts) };
  }

  /**
   * Draw the venue's facts into the page.
   */
  render() {
    const data = this.data;
    document.querySelector("#venue-name").textContent = data.name;
    document.querySelector("#venue-kind").textContent = data.kind;
    document.querySelector("#venue-address").textContent = data.address;
    document.querySelector("#venue-checked").textContent = data.lastChecked;
    const contact = document.querySelector("#venue-contact");
    contact.replaceChildren(
      VenuePage.textNode(`Phone ${data.phone} · `),
      VenuePage.link(`mailto:${data.email}`, data.email),
    );
    document.querySelector("#venue-quiet").textContent = data.quietTimes;
    this.renderHours();
    this.renderTopics();
    this.renderBarriers();
    for (const button of document.querySelectorAll("[data-topic-link]")) {
      button.addEventListener("click", () => this.showTopic(button.dataset.topicLink));
    }
  }

  /**
   * Draw the opening hours table.
   */
  renderHours() {
    const body = document.querySelector("#venue-hours tbody");
    body.replaceChildren();
    for (const day of DAYS) {
      const hours = this.data.hours[day];
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.scope = "row";
      name.textContent = day[0].toUpperCase() + day.slice(1);
      const time = document.createElement("td");
      time.textContent = hours ? `${hours.open} to ${hours.close}` : "Closed";
      row.append(name, time);
      body.append(row);
    }
  }

  /**
   * Draw one collapsible section per access topic, and the quick links to them.
   */
  renderTopics() {
    const list = document.querySelector("#access-topics");
    const nav = document.querySelector("#topic-nav");
    list.replaceChildren();
    nav.replaceChildren();
    for (const key of TOPICS) {
      const topic = this.data.topics[key];
      list.append(VenuePage.section(`topic-${key}`, topic.title, topic.facts));
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.topicLink = key;
      button.textContent = topic.title;
      nav.append(button);
    }
    const barriers = document.createElement("button");
    barriers.type = "button";
    barriers.dataset.topicLink = "barriers";
    barriers.textContent = "Known barriers";
    nav.append(barriers);
  }

  /**
   * Draw the known barriers list.
   */
  renderBarriers() {
    const list = document.querySelector("#barrier-list");
    list.replaceChildren(...this.data.barriers.map((fact) => VenuePage.item(fact)));
  }

  /**
   * Open, mark and scroll to one topic's section.
   *
   * :param topic: The topic key, or "barriers".
   */
  highlight(topic) {
    for (const old of document.querySelectorAll(".topic-highlight")) {
      old.classList.remove("topic-highlight");
    }
    const target = document.querySelector(topic === "barriers" ? "#barriers" : `#topic-${topic}`);
    if (!target) {
      return;
    }
    if (target.tagName === "DETAILS") {
      target.open = true;
    }
    target.classList.add("topic-highlight");
    target.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  /**
   * Build one <details> section with a list of facts.
   */
  static section(id, title, facts) {
    const details = document.createElement("details");
    details.id = id;
    details.className = "topic";
    const summary = document.createElement("summary");
    summary.textContent = title;
    const list = document.createElement("ul");
    list.append(...facts.map((fact) => VenuePage.item(fact)));
    details.append(summary, list);
    return details;
  }

  static item(text) {
    const li = document.createElement("li");
    li.textContent = text;
    return li;
  }

  static link(href, text) {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = text;
    return a;
  }

  static textNode(text) {
    return document.createTextNode(text);
  }
}
