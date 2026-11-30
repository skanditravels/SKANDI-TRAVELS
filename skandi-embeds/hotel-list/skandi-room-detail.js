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

  function roomGallery(photos, name) {
    const gallery = make("div", "hs-room-gallery");
    gallery.setAttribute("role", "group");
    gallery.setAttribute("aria-label", `${name} photos`);
    const figure = make("figure", "hs-room-gallery-figure");
    const main = make("img", "hs-room-page-image");
    const caption = make("figcaption", "hs-room-gallery-caption");
    main.loading = "lazy";
    figure.append(main, caption);
    gallery.append(figure);

    const status = make("span", "hs-room-gallery-status");
    status.setAttribute("role", "status");
    const thumbnails = photos.map((photo, index) => {
      const button = make("button", "hs-room-gallery-thumb");
      button.type = "button";
      button.setAttribute("aria-label", `Show photo ${index + 1} of ${photos.length} · ${photo.alt}`);
      const thumbnail = make("img", "");
      thumbnail.src = photo.src;
      thumbnail.alt = "";
      thumbnail.loading = "lazy";
      button.append(thumbnail);
      button.addEventListener("click", () => show(index));
      return button;
    });

    let current = 0;
    function show(index) {
      current = (index + photos.length) % photos.length;
      const photo = photos[current];
      main.src = photo.src;
      main.alt = photo.alt;
      caption.textContent = photo.dataset.caption;
      caption.hidden = !caption.textContent;
      status.textContent = `Photo ${current + 1} of ${photos.length}`;
      thumbnails.forEach((button, i) => button.setAttribute("aria-pressed", String(i === current)));
    }

    if (photos.length > 1) {
      const strip = make("div", "hs-room-gallery-thumbs");
      strip.append(...thumbnails);
      const controls = make("div", "hs-room-gallery-controls");
      const previous = make("button", "sj-button", "Previous");
      const next = make("button", "sj-button", "Next");
      previous.type = next.type = "button";
      previous.setAttribute("aria-label", "Previous room photo");
      next.setAttribute("aria-label", "Next room photo");
      previous.addEventListener("click", () => show(current - 1));
      next.addEventListener("click", () => show(current + 1));
      controls.append(previous, status, next);
      gallery.append(strip, controls);
    }
    show(0);
    return gallery;
  }

  function enhance(card) {
    if (!(card instanceof HTMLElement) || card.dataset.roomEnhanced === "true") return;

    const name = text(card.querySelector(".hs-room-copy h3")?.textContent) || "Room";
    const meta = card.querySelector(".hs-room-meta");
    const image = card.querySelector(".hs-room-media img");
    const photos = [...(card.querySelector(".hs-room-gallery-data")?.content.querySelectorAll("img") || [])];
    const imageFallback = card.querySelector(".hs-room-media.is-empty");
    const description = [...card.querySelectorAll(".hs-room-copy > p:not(.hs-room-code):not(.hs-room-meta)")];
    const features = card.querySelector(".hs-room-copy ul");

    const room = make("details", "hs-room hs-room-card");
    room.dataset.roomEnhanced = "true";
    const summary = make("summary", "hs-room-summary");
    if (image) {
      const thumbnail = image.cloneNode(true);
      thumbnail.alt = "";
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
    if (photos.length) {
      hero.append(roomGallery(photos, name));
    } else if (image) {
      const heroImage = image.cloneNode(true);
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
