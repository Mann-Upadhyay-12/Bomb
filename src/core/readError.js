// Something the player has to know about the picture they just gave a module ("no lights found …"). A
// module's picture reader throws it (after setting what it could read); the picture box says it in red
// (Dropzone.jsx), until the next picture. Toasts don't do: only the needy reminder shows those.
export class ReadError extends Error {}
