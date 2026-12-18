    import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
    import {
      get, push, ref, remove, set
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
    import {
      getDownloadURL, ref as storageRef, uploadBytes
    } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
    import { auth, db, hasFirebaseConfig, storage } from "./firebase.js";

    const appView = document.querySelector("#appView");
    const modalBackdrop = document.querySelector("#modalBackdrop");
    const modal = document.querySelector("#modal");
    const toast = document.querySelector("#toast");
    const appNotice = document.querySelector("#appNotice");
    let currentView = "movies";
    let movies = [];
    let publishers = [];
    let subgenres = [];
    let toastTimer;

    function escapeHTML(value) {
      return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      })[character]);
    }

    function showToast(message, isError = false) {
      toast.textContent = message;
      toast.classList.toggle("error", isError);
      toast.classList.remove("hidden");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.add("hidden"), 3600);
    }

    function setAppNotice(message = "", isError = false) {
      appNotice.textContent = message;
      appNotice.classList.toggle("error", isError);
      appNotice.classList.toggle("hidden", !message);
    }

    function getErrorMessage(error) {
      const code = error?.code || "";
      const messages = {
        "auth/invalid-email": "Enter a valid email address.",
        "auth/invalid-credential": "The email or password is incorrect.",
        "auth/email-already-in-use": "An account already exists for this email.",
        "auth/weak-password": "Choose a password with at least 6 characters.",
        "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
        "auth/network-request-failed": "Network error. Check your connection and try again."
      };
      return messages[code] || error?.message || "Something went wrong. Please try again.";
    }

    if (!hasFirebaseConfig) {
      window.location.replace("./login.html");
    } else {
      onAuthStateChanged(auth, user => {
        if (!user) {
          window.location.replace("./login.html");
          return;
        }
        appView.classList.remove("hidden");
        document.querySelector("#userEmail").textContent = user.email || "Signed in";
        document.querySelector("#userAvatar").textContent = (user.email || "T").slice(0, 1).toUpperCase();
        loadCollection();
      });
    }

    document.querySelector("#logoutBtn").addEventListener("click", async () => {
      try {
        await signOut(auth);
        window.location.replace("./login.html");
      } catch (error) {
        showToast(getErrorMessage(error), true);
      }
    });

    async function readCollection(path) {
      const snapshot = await get(ref(db, path));
      const value = snapshot.val();
      if (!value) return [];
      return Object.entries(value).map(([key, record]) => ({ id: key, ...record }));
    }

    async function loadCollection() {
      setAppNotice("");
      try {
        [movies, publishers, subgenres] = await Promise.all([
          readCollection("Movies"), readCollection("Publishers"), readCollection("Subgenres")
        ]);
        renderAll();
      } catch (error) {
        setAppNotice(`Could not load your Firebase data: ${getErrorMessage(error)}`, true);
      }
    }

    function renderAll() {
      renderMovies();
      renderPublishers();
      renderSubgenres();
    }

    function getSubgenreName(id) {
      return subgenres.find(item => item.id === id)?.name || "";
    }

    function getMovieSubgenreIds(movie) {
      const ids = Array.isArray(movie.subgenreIds) ? movie.subgenreIds : movie.subgenreId ? [movie.subgenreId] : [];
      return [...new Set(ids.filter(id => typeof id === "string" && id))];
    }

    function getMovieSubgenreNames(movie) {
      return getMovieSubgenreIds(movie).map(getSubgenreName).filter(Boolean);
    }

    function getPublisherName(id) {
      return publishers.find(item => item.id === id)?.name || "";
    }

    function safeExternalUrl(value) {
      try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
      } catch {
        return "";
      }
    }

    function renderMovies() {
      const search = document.querySelector("#movieSearch").value.trim().toLowerCase();
      const filtered = movies.filter(movie =>
        [movie.title, movie.director, movie.releaseYear, ...getMovieSubgenreNames(movie), getPublisherName(movie.publisherId)]
          .some(value => String(value ?? "").toLowerCase().includes(search))
      ).sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
      const publishedCount = movies.filter(movie => movie.isPublished === true).length;
      const rated = movies.filter(movie => Number.isFinite(Number(movie.rating)) && Number(movie.rating) > 0);
      const average = rated.length
        ? (rated.reduce((total, movie) => total + Number(movie.rating), 0) / rated.length).toFixed(1)
        : "—";
      document.querySelector("#totalMovies").textContent = movies.length;
      document.querySelector("#publishedMovies").textContent = publishedCount;
      document.querySelector("#averageRating").textContent = average === "—" ? average : `${average} ★`;
      document.querySelector("#movieCount").textContent = `${filtered.length} ${filtered.length === 1 ? "movie" : "movies"}`;
      const rows = document.querySelector("#movieRows");
      if (!filtered.length) {
        rows.innerHTML = `<tr><td colspan="7"><div class="empty-state"><strong>${movies.length ? "No matching movies" : "Your archive is waiting"}</strong>${movies.length ? "Try another search." : "Add your first favourite horror film to get started."}</div></td></tr>`;
        return;
      }
      rows.innerHTML = filtered.map(movie => {
        const stars = Math.max(0, Math.min(5, Math.round(Number(movie.rating) || 0)));
        const image = movie.posterUrl
          ? `<img src="${escapeHTML(movie.posterUrl)}" alt="">`
          : "✦";
        const movieSubgenres = getMovieSubgenreNames(movie).join(", ");
        return `<tr>
          <td><div class="movie-cell"><span class="poster">${image}</span><div><div class="movie-name">${escapeHTML(movie.title || "Untitled")}</div><div class="subline">${escapeHTML(movieSubgenres || "Uncategorized")}</div></div></div></td>
          <td>${escapeHTML(movie.director || "—")}</td>
          <td>${escapeHTML(movie.releaseYear || "—")}</td>
          <td>${escapeHTML(movie.runtimeMinutes ? `${movie.runtimeMinutes} min` : "—")}</td>
          <td><span class="stars" aria-label="${stars} out of 5 stars">${"★".repeat(stars)}${"☆".repeat(5 - stars)}</span></td>
          <td><span class="badge ${movie.isPublished ? "published" : "draft"}">${movie.isPublished ? "Published" : "Draft"}</span></td>
          <td><div class="row-actions"><button class="icon-button" type="button" data-action="edit-movie" data-id="${escapeHTML(movie.id)}" aria-label="Edit ${escapeHTML(movie.title)}">Edit</button><button class="icon-button" type="button" data-action="delete-movie" data-id="${escapeHTML(movie.id)}" aria-label="Delete ${escapeHTML(movie.title)}">Delete</button></div></td>
        </tr>`;
      }).join("");
    }

    function renderPublishers() {
      const grid = document.querySelector("#publisherGrid");
      if (!publishers.length) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><strong>No publishers yet</strong>Add a studio or label to your workspace.</div>`;
        return;
      }
      grid.innerHTML = publishers.slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))).map(publisher => {
        const logo = publisher.logoUrl
          ? `<img src="${escapeHTML(publisher.logoUrl)}" alt="">`
          : escapeHTML((publisher.name || "?").slice(0, 1).toUpperCase());
        const websiteUrl = safeExternalUrl(publisher.website || "");
        const website = websiteUrl ? `<a class="muted" href="${escapeHTML(websiteUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(publisher.website)}</a>` : "";
        return `<article class="publisher-card">
          <div class="publisher-head"><div class="publisher-logo">${logo}</div><div><h3>${escapeHTML(publisher.name || "Unnamed publisher")}</h3><div class="subline">${website}</div></div></div>
          ${publisher.description ? `<p>${escapeHTML(publisher.description)}</p>` : ""}
          <div class="row-actions"><button class="icon-button" type="button" data-action="edit-publisher" data-id="${escapeHTML(publisher.id)}">Edit</button><button class="icon-button" type="button" data-action="delete-publisher" data-id="${escapeHTML(publisher.id)}">Delete</button></div>
        </article>`;
      }).join("");
    }

    function renderSubgenres() {
      const list = document.querySelector("#subgenreList");
      if (!subgenres.length) {
        list.innerHTML = `<div class="empty-state"><strong>No subgenres yet</strong>Add some labels to organize your movies.</div>`;
        return;
      }
      list.innerHTML = subgenres.slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))).map(subgenre =>
        `<div class="subgenre-row"><strong>${escapeHTML(subgenre.name || "Unnamed subgenre")}</strong><span>${escapeHTML(subgenre.id)}</span><div class="row-actions"><button class="icon-button" type="button" data-action="edit-subgenre" data-id="${escapeHTML(subgenre.id)}">Edit</button><button class="icon-button" type="button" data-action="delete-subgenre" data-id="${escapeHTML(subgenre.id)}">Delete</button></div></div>`
      ).join("");
    }

    document.querySelector("#movieSearch").addEventListener("input", renderMovies);
    document.querySelectorAll(".nav-item[data-view]").forEach(button => button.addEventListener("click", () => {
      currentView = button.dataset.view;
      document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item === button));
      document.querySelectorAll("[data-panel]").forEach(panel => panel.classList.toggle("hidden", panel.dataset.panel !== currentView));
      document.querySelector("#topTitle").textContent = { movies: "Horror movies", publishers: "Publishers", subgenres: "Subgenres" }[currentView];
    }));

    function openModal(title, formContents, wide = false) {
      modal.classList.toggle("modal-wide", wide);
      modal.innerHTML = `<div class="modal-head"><div><span class="eyebrow">The Things I've Seen</span><h2 id="modalTitle">${escapeHTML(title)}</h2></div><button class="icon-button" type="button" data-close-modal aria-label="Close dialog">✕</button></div>${formContents}`;
      modalBackdrop.classList.remove("hidden");
      modal.querySelectorAll("[data-subgenre-picker]").forEach(picker => renderSubgenrePicker(picker));
      modal.querySelectorAll("[data-publisher-picker]").forEach(picker => renderPublisherPicker(picker));
      modal.querySelector("input:not([type=hidden]), [data-subgenre-toggle], select, textarea")?.focus();
    }

    function closeModal() {
      modalBackdrop.classList.add("hidden");
      modal.innerHTML = "";
    }

    modalBackdrop.addEventListener("click", event => {
      if (event.target === modalBackdrop || event.target.closest("[data-close-modal]")) closeModal();
    });
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape" || modalBackdrop.classList.contains("hidden")) return;
      const openPicker = modal.querySelector("[data-subgenre-picker].is-open, [data-publisher-picker].is-open");
      if (openPicker?.matches("[data-subgenre-picker]")) renderSubgenrePicker(openPicker, false);
      else if (openPicker) renderPublisherPicker(openPicker, false);
      else closeModal();
    });

    function renderSubgenrePicker(picker, isOpen = false) {
      const selectedIds = [...new Set(JSON.parse(picker.dataset.selectedIds || "[]"))];
      picker.dataset.selectedIds = JSON.stringify(selectedIds);
      const selectedSet = new Set(selectedIds);
      const selectedContainer = picker.querySelector("[data-selected-subgenres]");
      selectedContainer.innerHTML = selectedIds.map((id, index) => {
        const name = getSubgenreName(id) || "Unknown subgenre";
        const comma = index < selectedIds.length - 1 ? `<span class="subgenre-comma" aria-hidden="true">,</span>` : "";
        return `<span class="subgenre-chip-wrap"><span class="subgenre-chip"><span>${escapeHTML(name)}</span><button class="subgenre-remove" type="button" data-remove-subgenre="${escapeHTML(id)}" aria-label="Remove ${escapeHTML(name)}" title="Remove ${escapeHTML(name)}">×</button></span>${comma}</span>`;
      }).join("");

      const options = subgenres.filter(item => !selectedSet.has(item.id));
      const dropdown = picker.querySelector("[data-subgenre-options]");
      dropdown.innerHTML = options.length
        ? options.map(item => `<button class="subgenre-option" type="button" role="option" aria-selected="false" data-subgenre-choice="${escapeHTML(item.id)}">${escapeHTML(item.name)}</button>`).join("")
        : `<div class="subgenre-empty-option">${subgenres.length ? "All subgenres selected" : "No subgenres available"}</div>`;
      picker.classList.toggle("is-open", isOpen);
      dropdown.classList.toggle("hidden", !isOpen);
      picker.querySelector("[data-subgenre-toggle]").setAttribute("aria-expanded", String(isOpen));
    }

    function renderPublisherPicker(picker, isOpen = false) {
      const selectedId = picker.dataset.selectedId || "";
      const selectedPublisher = publishers.find(item => item.id === selectedId);
      const label = picker.querySelector("[data-publisher-label]");
      label.textContent = selectedPublisher?.name || (selectedId ? "Unknown publisher" : "No publisher");
      label.classList.toggle("has-selection", Boolean(selectedPublisher));

      const dropdown = picker.querySelector("[data-publisher-options]");
      dropdown.innerHTML = [
        `<button class="subgenre-option" type="button" role="option" aria-selected="${!selectedId}" data-publisher-choice="">No publisher</button>`,
        ...publishers.map(item => `<button class="subgenre-option" type="button" role="option" aria-selected="${item.id === selectedId}" data-publisher-choice="${escapeHTML(item.id)}">${escapeHTML(item.name)}</button>`)
      ].join("");
      picker.classList.toggle("is-open", isOpen);
      dropdown.classList.toggle("hidden", !isOpen);
      picker.querySelector("[data-publisher-toggle]").setAttribute("aria-expanded", String(isOpen));
    }

    modal.addEventListener("click", event => {
      const toggle = event.target.closest("[data-subgenre-toggle]");
      if (toggle) {
        const picker = toggle.closest("[data-subgenre-picker]");
        renderSubgenrePicker(picker, !picker.classList.contains("is-open"));
        return;
      }

      const publisherToggle = event.target.closest("[data-publisher-toggle]");
      if (publisherToggle) {
        const picker = publisherToggle.closest("[data-publisher-picker]");
        renderPublisherPicker(picker, !picker.classList.contains("is-open"));
        return;
      }

      const publisherChoice = event.target.closest("[data-publisher-choice]");
      if (publisherChoice) {
        const picker = publisherChoice.closest("[data-publisher-picker]");
        picker.dataset.selectedId = publisherChoice.dataset.publisherChoice;
        renderPublisherPicker(picker, false);
        return;
      }

      const choice = event.target.closest("[data-subgenre-choice]");
      const removeButton = event.target.closest("[data-remove-subgenre]");
      if (!choice && !removeButton) return;

      const picker = event.target.closest("[data-subgenre-picker]");
      const selectedIds = JSON.parse(picker.dataset.selectedIds || "[]");
      if (choice && !selectedIds.includes(choice.dataset.subgenreChoice)) {
        selectedIds.push(choice.dataset.subgenreChoice);
      } else if (removeButton) {
        const index = selectedIds.indexOf(removeButton.dataset.removeSubgenre);
        if (index !== -1) selectedIds.splice(index, 1);
      }
      picker.dataset.selectedIds = JSON.stringify(selectedIds);
      renderSubgenrePicker(picker, true);
    });

    document.addEventListener("click", event => {
      const clickedPicker = event.target.closest("[data-subgenre-picker], [data-publisher-picker]");
      modal.querySelectorAll(".subgenre-picker.is-open").forEach(picker => {
        if (picker === clickedPicker) return;
        if (picker.matches("[data-subgenre-picker]")) renderSubgenrePicker(picker, false);
        else renderPublisherPicker(picker, false);
      });
    });

    function movieForm(movie = {}) {
      const editing = Boolean(movie.id);
      const selectedSubgenreIds = getMovieSubgenreIds(movie);
      const imagePreview = movie.posterUrl ? `<img class="image-preview" src="${escapeHTML(movie.posterUrl)}" alt="Current movie poster">` : "";
      return `<form id="movieForm" class="form-stack" data-id="${escapeHTML(movie.id || "")}">
        <label class="field"><span>Movie title</span><input name="title" required maxlength="160" value="${escapeHTML(movie.title || "")}" placeholder="e.g. The Night House"></label>
        <div class="form-stack movie-fields" style="grid-template-columns:1fr 1fr;gap:12px">
          <label class="field"><span>Director</span><input name="director" maxlength="120" value="${escapeHTML(movie.director || "")}" placeholder="Director name"></label>
          <label class="field"><span>Release year</span><input name="releaseYear" type="number" min="1888" max="2100" step="1" value="${escapeHTML(movie.releaseYear || "")}" placeholder="2020"></label>
          <label class="field"><span>Runtime (minutes)</span><input name="runtimeMinutes" type="number" min="1" max="1000" step="1" value="${escapeHTML(movie.runtimeMinutes || "")}" placeholder="108"></label>
          <label class="field"><span>Rating</span><select name="rating" required><option value="">Choose rating</option>${[1,2,3,4,5].map(rating => `<option value="${rating}" ${Number(movie.rating) === rating ? "selected" : ""}>${"★".repeat(rating)}${"☆".repeat(5-rating)} (${rating}/5)</option>`).join("")}</select></label>
          <div class="field"><span id="movieSubgenreLabel">Subgenres</span><div class="subgenre-picker" data-subgenre-picker data-selected-ids="${escapeHTML(JSON.stringify(selectedSubgenreIds))}">
            <div class="subgenre-selection">
              <div class="subgenre-chips" data-selected-subgenres aria-labelledby="movieSubgenreLabel"></div>
              <button class="subgenre-toggle" type="button" data-subgenre-toggle aria-haspopup="listbox" aria-expanded="false" aria-controls="movieSubgenreOptions"><span>Choose subgenres</span><span aria-hidden="true">⌄</span></button>
            </div>
            <div id="movieSubgenreOptions" class="subgenre-dropdown hidden" data-subgenre-options role="listbox" aria-multiselectable="true"></div>
          </div></div>
          <div class="field"><span id="moviePublisherLabel">Publisher</span><div class="subgenre-picker publisher-picker" data-publisher-picker data-selected-id="${escapeHTML(movie.publisherId || "")}">
            <div class="subgenre-selection">
              <button class="subgenre-toggle publisher-toggle" type="button" data-publisher-toggle aria-haspopup="listbox" aria-expanded="false" aria-controls="moviePublisherOptions"><span data-publisher-label>No publisher</span><span aria-hidden="true">⌄</span></button>
            </div>
            <div id="moviePublisherOptions" class="subgenre-dropdown hidden" data-publisher-options role="listbox" aria-labelledby="moviePublisherLabel"></div>
          </div></div>
        </div>
        <label class="field"><span>Movie poster (optional)</span><input name="poster" type="file" accept="image/*">${imagePreview}</label>
        <label class="check-row"><input name="isPublished" type="checkbox" ${movie.isPublished ? "checked" : ""}> Publish this movie</label>
        <div class="modal-actions"><button class="button secondary" type="button" data-close-modal>Cancel</button><button class="button" type="submit">${editing ? "Save changes" : "Add movie"}</button></div>
      </form>`;
    }

    function publisherForm(publisher = {}) {
      const editing = Boolean(publisher.id);
      const imagePreview = publisher.logoUrl ? `<img class="image-preview" src="${escapeHTML(publisher.logoUrl)}" alt="Current publisher logo">` : "";
      return `<form id="publisherForm" class="form-stack" data-id="${escapeHTML(publisher.id || "")}">
        <label class="field"><span>Publisher name</span><input name="name" required maxlength="120" value="${escapeHTML(publisher.name || "")}" placeholder="e.g. A24"></label>
        <label class="field"><span>Website (optional)</span><input name="website" type="url" maxlength="300" value="${escapeHTML(publisher.website || "")}" placeholder="https://example.com"></label>
        <label class="field"><span>Description (optional)</span><textarea name="description" maxlength="500" placeholder="A short note about this publisher">${escapeHTML(publisher.description || "")}</textarea></label>
        <label class="field"><span>Logo (optional)</span><input name="logo" type="file" accept="image/*">${imagePreview}</label>
        <div class="modal-actions"><button class="button secondary" type="button" data-close-modal>Cancel</button><button class="button" type="submit">${editing ? "Save changes" : "Add publisher"}</button></div>
      </form>`;
    }

    function subgenreForm(subgenre = {}) {
      const editing = Boolean(subgenre.id);
      return `<form id="subgenreForm" class="form-stack" data-id="${escapeHTML(subgenre.id || "")}">
        <label class="field"><span>Subgenre name</span><input name="name" required maxlength="80" value="${escapeHTML(subgenre.name || "")}" placeholder="e.g. Folk horror"></label>
        <div class="modal-actions"><button class="button secondary" type="button" data-close-modal>Cancel</button><button class="button" type="submit">${editing ? "Save changes" : "Add subgenre"}</button></div>
      </form>`;
    }

    document.querySelector("#addMovieBtn").addEventListener("click", () => openModal("Add a horror movie", movieForm(), true));
    document.querySelector("#addPublisherBtn").addEventListener("click", () => openModal("Add a publisher", publisherForm()));
    document.querySelector("#addSubgenreBtn").addEventListener("click", () => openModal("Add a subgenre", subgenreForm()));

    async function uploadImage(file, folder, id) {
      if (!file || file.size === 0) return "";
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const imageRef = storageRef(storage, `${folder}/${id}/${Date.now()}-${safeName}`);
      const uploaded = await uploadBytes(imageRef, file, { contentType: file.type });
      return getDownloadURL(uploaded.ref);
    }

    modal.addEventListener("submit", async event => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      try {
        const data = new FormData(form);
        const existingId = form.dataset.id;
        if (form.id === "movieForm") {
          const id = existingId || push(ref(db, "Movies")).key;
          if (!id) throw new Error("Could not create a movie record.");
          const oldMovie = movies.find(item => item.id === existingId);
          const posterUrl = await uploadImage(data.get("poster"), "movie-posters", id) || oldMovie?.posterUrl || "";
          const subgenreIds = JSON.parse(form.querySelector("[data-subgenre-picker]").dataset.selectedIds || "[]");
          const publisherId = form.querySelector("[data-publisher-picker]").dataset.selectedId || "";
          const record = {
            title: String(data.get("title")).trim(),
            runtimeMinutes: data.get("runtimeMinutes") ? Number(data.get("runtimeMinutes")) : null,
            director: String(data.get("director") || "").trim(),
            releaseYear: data.get("releaseYear") ? Number(data.get("releaseYear")) : null,
            isPublished: data.get("isPublished") === "on",
            rating: Number(data.get("rating")),
            subgenreIds,
            publisherId,
            posterUrl
          };
          await set(ref(db, `Movies/${id}`), record);
          showToast(existingId ? "Movie updated." : "Movie added to your collection.");
        } else if (form.id === "publisherForm") {
          const id = existingId || push(ref(db, "Publishers")).key;
          if (!id) throw new Error("Could not create a publisher record.");
          const oldPublisher = publishers.find(item => item.id === existingId);
          const logoUrl = await uploadImage(data.get("logo"), "publisher-logos", id) || oldPublisher?.logoUrl || "";
          await set(ref(db, `Publishers/${id}`), {
            name: String(data.get("name")).trim(),
            website: String(data.get("website") || "").trim(),
            description: String(data.get("description") || "").trim(),
            logoUrl
          });
          showToast(existingId ? "Publisher updated." : "Publisher added.");
        } else if (form.id === "subgenreForm") {
          const name = String(data.get("name")).trim();
          const id = existingId || push(ref(db, "Subgenres")).key;
          if (!id) throw new Error("Could not create a subgenre record.");
          await set(ref(db, `Subgenres/${id}`), { name, id });
          showToast(existingId ? "Subgenre updated." : "Subgenre added.");
        } else {
          return;
        }
        closeModal();
        await loadCollection();
      } catch (error) {
        showToast(getErrorMessage(error), true);
        submit.disabled = false;
      }
    });

    async function deleteRecord(path, id, label) {
      if (!window.confirm(`Delete this ${label}? This action cannot be undone.`)) return;
      try {
        await remove(ref(db, `${path}/${id}`));
        showToast(`${label[0].toUpperCase()}${label.slice(1)} deleted.`);
        await loadCollection();
      } catch (error) {
        showToast(getErrorMessage(error), true);
      }
    }

    document.querySelector(".content").addEventListener("click", event => {
      const button = event.target.closest("[data-action]");
      if (!button) return;
      const { action, id } = button.dataset;
      if (action === "edit-movie") {
        const movie = movies.find(item => item.id === id);
        if (movie) openModal("Edit movie", movieForm(movie), true);
      } else if (action === "edit-publisher") {
        const publisher = publishers.find(item => item.id === id);
        if (publisher) openModal("Edit publisher", publisherForm(publisher));
      } else if (action === "edit-subgenre") {
        const subgenre = subgenres.find(item => item.id === id);
        if (subgenre) openModal("Edit subgenre", subgenreForm(subgenre));
      } else if (action === "delete-movie") {
        deleteRecord("Movies", id, "movie");
      } else if (action === "delete-publisher") {
        deleteRecord("Publishers", id, "publisher");
      } else if (action === "delete-subgenre") {
        deleteRecord("Subgenres", id, "subgenre");
      }
    });
