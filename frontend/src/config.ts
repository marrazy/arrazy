// Site-wide settings. Change names, links and the API here, not in the pages.

export const SITE = {
  name: "Muhammad Alfatih Arrazy",
  title: "Arzy · arrazy.com",
  description:
    "Muhammad Alfatih Arrazy. Software and data at Pertamina, information technology at UTS. Interested in data engineering, software engineering and data analytics.",
  // Set PUBLIC_API_URL in frontend/.env to use a local backend, e.g. http://127.0.0.1:8000/v1
  api: import.meta.env.PUBLIC_API_URL ?? "https://api.arrazy.com/v1",
  // Photos, from the R2 bucket "arrazy-photos" (see src/lib/photos.ts)
  images: "https://img.arrazy.com",
  resume: "/MARRAZY_RESUME.pdf",
};

export const NAV = [
  { href: "/#projects", label: "Projects" },
  { href: "/photos/", label: "Photos" },
  { href: "/playlist/", label: "Playlist" },
];
