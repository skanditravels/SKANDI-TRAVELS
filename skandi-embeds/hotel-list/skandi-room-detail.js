(() => {
  const hotelDetail = document.getElementById("hotelDetail");
  if (!hotelDetail) return;

  const text = value => String(value ?? "").trim();
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  function module(title, body) {
    const section = make("section", "hs-room-module");
    section.append(make("h3", "hs-room-module-title", title), body);
    return section;
  }

  function enhance(card) {
    if (!(card instanceof HTMLElement) || card.dataset.roomEnhanced === "true") return;

    const name = text(card.querySelector(".hs-room-copy h3")?.textContent) || "Room";
    const meta = card.querySelector(".hs-room-meta");
    const image = card.querySelector(".hs-room-media img");
    const imageFallback = card.querySelector(".hs-room-media.is-empty");
    const description = [...card.querySelectorAll(".hs-room-copy > p:not(.hs-room-code):not(.hs-room-meta)")];
    const features = card.querySelector(".hs-room-copy ul");

    const room = make("details", "hs-room hs-room-card");
    room.dataset.roomEnhanced = "true";
    const summary = make("summary", "hs-room-summary");
    if (image) {
      const thumbnail = image.cloneNode(true);
      thumbnail.alt = `${name} room`;
      thumbnail.className = "hs-room-thumbnail";
      summary.append(thumbnail);
    } else {
      summary.append(make("span", "hs-room-thumbnail hs-room-thumbnail-empty", "Room photo unavailable"));
    }
    const summaryCopy = make("span", "hs-room-summary-copy");
    summaryCopy.append(make("strong", "", name));
    if (meta) summaryCopy.append(make("span", "hs-room-summary-meta", text(meta.textContent)));
    summary.append(summaryCopy, make("span", "hs-room-open-label", "View room details"));

    const page = make("div", "hs-room-page");
    const hero = make("header", "hs-room-page-hero");
    if (image) {
      const heroImage = image.cloneNode(true);
      heroImage.alt = `${name} at the hotel`;
      heroImage.className = "hs-room-page-image";
      hero.append(heroImage);
    } else if (imageFallback) {
      hero.append(make("div", "hs-room-page-image hs-room-page-image-empty", "Room photo unavailable"));
    }
    const heroCopy = make("div", "hs-room-page-copy");
    heroCopy.append(
      make("p", "hs-room-kicker", "ROOM DETAILS"),
      make("h2", "", name),
      make("p", "hs-room-hotel-name", text(document.getElementById("hotelTitle")?.textContent))
    );
    if (meta) heroCopy.append(make("p", "hs-room-page-meta", text(meta.textContent)));
    hero.append(heroCopy);
    page.append(hero);

    if (description.length) {
      const copy = make("div", "hs-room-description");
      description.forEach(paragraph => copy.append(make("p", "", text(paragraph.textContent))));
      page.append(module("About this room", copy));
    }

    if (features?.children.length) {
      const amenities = make("ul", "hs-room-amenities");
      [...features.children].forEach(item => amenities.append(make("li", "", text(item.textContent))));
      page.append(module("Room amenities", amenities));
    }

    if (meta || card.querySelector(".hs-room-code")) {
      const facts = make("dl", "hs-room-facts");
      const code = text(card.querySelector(".hs-room-code")?.textContent);
      if (code) {
        const item = make("div", "");
        item.append(make("dt", "", "Room code"), make("dd", "", code));
        facts.append(item);
      }
      if (meta) {
        const item = make("div", "");
        item.append(make("dt", "", "Room details"), make("dd", "", text(meta.textContent)));
        facts.append(item);
      }
      page.append(module("At a glance", facts));
    }

    const bookingNote = make("p", "hs-room-booking-note", "Check dates and availability using the hotel booking form above. Room availability is confirmed by the booking search.");
    page.append(bookingNote);

    room.append(summary, page);
    card.replaceWith(room);
    room.addEventListener("toggle", () => {
      if (room.open) room.scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
  }

  function enhanceAll() {
    hotelDetail.querySelectorAll(".hs-room-card").forEach(enhance);
  }

  enhanceAll();
  const observer = new MutationObserver(enhanceAll);
  observer.observe(hotelDetail, { childList: true, subtree: true });
})();
