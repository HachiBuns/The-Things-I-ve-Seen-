import { onAuthStateChanged, signInWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { auth, hasFirebaseConfig } from "./firebase.js";

const authForm = document.querySelector("#authForm");
const authEmail = document.querySelector("#authEmail");
const authPassword = document.querySelector("#authPassword");
const authSubmit = document.querySelector("#authSubmit");
const authNotice = document.querySelector("#authNotice");

function getErrorMessage(error) {
  const messages = {
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again."
  };
  return messages[error?.code] || error?.message || "Could not sign in. Please try again.";
}

if (hasFirebaseConfig) {
  onAuthStateChanged(auth, user => {
    if (user) window.location.replace("./manage.html");
  });
} else {
  authNotice.textContent = "Firebase is not configured. Update the Firebase settings in firebase.js to enable sign-in.";
  authEmail.disabled = true;
  authPassword.disabled = true;
  authSubmit.disabled = true;
}

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!hasFirebaseConfig) return;

  authNotice.textContent = "";
  authSubmit.disabled = true;
  try {
    await signInWithEmailAndPassword(auth, authEmail.value.trim(), authPassword.value);
    window.location.replace("./manage.html");
  } catch (error) {
    authNotice.textContent = getErrorMessage(error);
    authSubmit.disabled = false;
  }
});
