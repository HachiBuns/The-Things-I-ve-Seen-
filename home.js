import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  equalTo, get, orderByChild, query, ref
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { auth, db, hasFirebaseConfig } from "./firebase.js";

const homeNotice = document.querySelector("#homeNotice");
const movieGrid = document.querySelector("#homeMovieGrid");
const loginLink = document.querySelector("#loginLink");
const manageLink = document.querySelector("#manageLink");
const homeLogoutBtn = document.querySelector("#homeLogoutBtn");

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function safeImageURL(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function showHomeNotice(message, isError = false) {
  homeNotice.textContent = message;
  homeNotice.classList.toggle("error", isError);
  homeNotice.classList.toggle("hidden", !message);
}

function getErrorMessage(error) {
  if (error?.message?.includes("Index not defined")) {
    return 'Add ".indexOn": "isPublished" to the Movies rules and allow the public published-movie query.';
  }
  if (error?.code === "PERMISSION_DENIED" || error?.message?.includes("PERMISSION_DENIED")) {
    return "Public movie data could not be read. Allow public reads of published Movies and Subgenres in your Realtime Database rules.";
  }
  return error?.message || "Could not load the public movie list.";
}

function renderMovies(movies, subgenres) {
  const ratedMovies = movies
    .filter(movie => {
      const rating = Number(movie.rating);
      return movie.isPublished === true && Number.isFinite(rating) && rating >= 1 && rating <= 5;
    })
    .sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));

  document.querySelector("#homeMovieCount").textContent =
    `${ratedMovies.length} ${ratedMovies.length === 1 ? "film" : "films"}`;

  if (!ratedMovies.length) {
    movieGrid.innerHTML = `<div class="empty-state home-empty"><strong>No rated films yet</strong>Published movies with a rating will appear here.</div>`;
    return;
  }

  movieGrid.innerHTML = ratedMovies.map(movie => {
    const rating = Number(movie.rating);
    const stars = Math.round(rating);
    const posterURL = safeImageURL(movie.posterUrl || "");
    const poster = posterURL
      ? `<img src="${escapeHTML(posterURL)}" alt="Poster for ${escapeHTML(movie.title || "Untitled")}">`
      : `<span aria-hidden="true">✦</span>`;
    const subgenreIds = [...new Set(
      Array.isArray(movie.subgenreIds) ? movie.subgenreIds : movie.subgenreId ? [movie.subgenreId] : []
    )];
    const subgenreNames = subgenreIds
      .map(id => subgenres.find(item => item.id === id)?.name)
      .filter(Boolean)
      .join(", ");
    const details = [movie.releaseYear, movie.runtimeMinutes ? `${movie.runtimeMinutes} min` : ""]
      .filter(Boolean)
      .join(" · ");

    return `<article class="home-movie-card">
      <div class="home-poster">${poster}</div>
      <div class="home-movie-info">
        <div class="home-movie-topline">${subgenreNames ? `<span class="home-genre">${escapeHTML(subgenreNames)}</span>` : ""}<span class="home-rating">${"★".repeat(stars)}${"☆".repeat(5 - stars)}</span></div>
        <h2>${escapeHTML(movie.title || "Untitled")}</h2>
        <p class="home-movie-details">${escapeHTML(details || "Horror film")}</p>
        ${movie.director ? `<p class="home-director">Directed by ${escapeHTML(movie.director)}</p>` : ""}
        <span class="home-rating-number">${rating} / 5</span>
      </div>
    </article>`;
  }).join("");
}

async function loadMovies() {
  showHomeNotice("");
  movieGrid.innerHTML = `<div class="empty-state home-empty">Loading films…</div>`;
  try {
    const publishedMovies = query(ref(db, "Movies"), orderByChild("isPublished"), equalTo(true));
    const [moviesSnapshot, subgenresSnapshot] = await Promise.all([
      get(publishedMovies),
      get(ref(db, "Subgenres"))
    ]);
    const movieData = moviesSnapshot.val() || {};
    const subgenreData = subgenresSnapshot.val() || {};
    const movies = Object.entries(movieData).map(([id, movie]) => ({ id, ...movie }));
    const subgenres = Object.entries(subgenreData).map(([id, subgenre]) => ({ id, ...subgenre }));
    renderMovies(movies, subgenres);
  } catch (error) {
    showHomeNotice(getErrorMessage(error), true);
    movieGrid.innerHTML = "";
  }
}

function showSignedInNavigation(user) {
  const isSignedIn = Boolean(user);
  loginLink.classList.toggle("hidden", isSignedIn);
  manageLink.classList.toggle("hidden", !isSignedIn);
  homeLogoutBtn.classList.toggle("hidden", !isSignedIn);
  const email = document.querySelector("#homeUserEmail");
  email.textContent = user?.email || "";
  email.classList.toggle("hidden", !isSignedIn);
}

if (hasFirebaseConfig) {
  onAuthStateChanged(auth, showSignedInNavigation);
  loadMovies();
} else {
  showHomeNotice("Firebase is not configured. Update the Firebase settings in firebase.js.", true);
}

homeLogoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
  } catch (error) {
    showHomeNotice(error?.message || "Could not sign out.", true);
  }
});
