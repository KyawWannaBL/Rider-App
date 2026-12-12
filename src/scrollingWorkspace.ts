import "./scrollingWorkspace.css";

const root = document.getElementById("root");
const clipOverflow = /^(auto|scroll|hidden|clip|overlay)$/;
const scrollOverflow = /^(auto|scroll|overlay)$/;
const stickyHeader = "[data-rider-screen-header]";
const tableHead = "table > thead";
const observedSizes = new Set<HTMLElement>();
const areas = new Set<HTMLElement>();
const nearby = new Set<HTMLTableSectionElement>();
let header: HTMLElement | null = null;
let frame = 0;
let needsScan = true;
let cover = 0;
interface TableHeader {
  table: HTMLTableElement;
  clips: HTMLElement[];
  offset: number;
}

let tables = new Map<HTMLTableSectionElement, TableHeader>();

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}

function rescan() {
  needsScan = true;
  schedule();
}

const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(rescan) : null;
const visibility = typeof IntersectionObserver === "function" ? new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    const head = (target as HTMLTableElement).tHead;
    if (!head) continue;
    if (isIntersecting && tables.has(head)) nearby.add(head);
    else nearby.delete(head);
  }
  schedule();
}, { rootMargin: "160px" }) : null;

function scan() {
  if (!root) return;
  header = root.querySelector(stickyHeader);
  const sizeTargets = new Set<HTMLElement>([root]);
  if (header) sizeTargets.add(header);
  const next = new Map<HTMLTableSectionElement, TableHeader>();
  const activeAreas = new Set<HTMLElement>();

  for (const head of root.querySelectorAll<HTMLTableSectionElement>(tableHead)) {
    const table = head.parentElement as HTMLTableElement;
    if (!table.tBodies.length || table.closest("[aria-hidden='true'], [data-scroll-freeze='off']")) continue;
    const clips: HTMLElement[] = [];
    let horizontalArea: HTMLElement | null = null;
    for (let element = table.parentElement; element && element !== document.body; element = element.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(element);
      if (clipOverflow.test(overflowY)) clips.push(element);
      if (!horizontalArea && scrollOverflow.test(overflowX)) horizontalArea = element;
    }
    if (!tables.has(head)) {
      head.setAttribute("data-scroll-table-head", "");
      visibility?.observe(table);
      nearby.add(head);
    }
    next.set(head, { table, clips, offset: tables.get(head)?.offset ?? 0 });
    if (!horizontalArea) continue;
    sizeTargets.add(horizontalArea);
    if (horizontalArea.scrollWidth <= horizontalArea.clientWidth + 1) continue;
    activeAreas.add(horizontalArea);
    if (horizontalArea.matches("[tabindex], [role], [aria-label], [aria-labelledby]")) continue;
    const name = table.caption?.textContent?.trim()
      || horizontalArea.closest("section")?.querySelector("h2, h3")?.textContent?.trim()
      || (horizontalArea.closest("[lang='my']") ? "အလျားလိုက် ရွှေ့နိုင်သော ဇယား" : "Scrollable table");
    horizontalArea.tabIndex = 0;
    horizontalArea.setAttribute("role", "region");
    horizontalArea.setAttribute("aria-label", name);
    horizontalArea.setAttribute("data-scroll-table-region", "");
    areas.add(horizontalArea);
  }

  for (const head of tables.keys()) {
    if (next.has(head)) continue;
    const previous = tables.get(head);
    if (previous && !next.has(previous.table.tHead!)) visibility?.unobserve(previous.table);
    nearby.delete(head);
    head.removeAttribute("data-scroll-table-head");
    head.style.removeProperty("--table-offset");
  }
  tables = next;
  for (const area of areas) {
    if (activeAreas.has(area)) continue;
    area.removeAttribute("data-scroll-table-region");
    area.removeAttribute("tabindex");
    area.removeAttribute("role");
    area.removeAttribute("aria-label");
    areas.delete(area);
  }
  for (const element of observedSizes) {
    if (sizeTargets.has(element)) continue;
    sizes?.unobserve(element);
    observedSizes.delete(element);
  }
  for (const element of sizeTargets) {
    if (observedSizes.has(element)) continue;
    sizes?.observe(element);
    observedSizes.add(element);
  }
}

function update() {
  frame = 0;
  if (needsScan) {
    needsScan = false;
    scan();
  }
  const bottom = header?.getBoundingClientRect().bottom ?? 0;
  const topEdge = Math.max(0, bottom);
  const updates: Array<[HTMLTableSectionElement, number]> = [];
  for (const head of nearby) {
    const record = tables.get(head);
    if (!record) continue;
    const tableRect = record.table.getBoundingClientRect();
    const headRect = head.getBoundingClientRect();
    if (!headRect.height || tableRect.bottom <= 0 || tableRect.top >= window.innerHeight) continue;
    let top = topEdge;
    let end = Math.min(tableRect.bottom, window.innerHeight);
    for (const clip of record.clips) {
      const clipTop = clip.getBoundingClientRect().top + clip.clientTop;
      top = Math.max(top, clipTop);
      end = Math.min(end, clipTop + clip.clientHeight);
    }
    const offset = Math.max(0, Math.round(Math.min(top, end - headRect.height) - headRect.top + record.offset));
    if (offset !== record.offset) {
      record.offset = offset;
      updates.push([head, offset]);
    }
  }
  if (cover !== topEdge) {
    cover = topEdge;
    document.documentElement.style.setProperty("--rider-screen-cover", cover + "px");
  }
  for (const [head, offset] of updates) head.style.setProperty("--table-offset", offset + "px");
}

if (root) {
  const selector = tableHead + ", table, " + stickyHeader;
  new MutationObserver(records => {
    if (records.some(({ target, addedNodes, removedNodes }) =>
      (target instanceof Element && target.closest("table, " + stickyHeader)) ||
      [...addedNodes, ...removedNodes].some(node => node instanceof Element &&
        (node.matches(selector) || node.querySelector(selector))))) rescan();
  }).observe(root, { subtree: true, childList: true });
  window.addEventListener("scroll", schedule, { passive: true, capture: true });
  window.addEventListener("resize", rescan, { passive: true });
  document.fonts?.ready.then(rescan);
  schedule();
}
