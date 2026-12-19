import type { MetadataRoute } from "next";

// Lets families add Josiah Care to their phone's home screen. On iPhone,
// reminders work only once it is added there.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Josiah Care",
    short_name: "Josiah Care",
    description: "Everyone caring for your child, on the same page. One shared place for visits, medicines, feeds and notes.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F8F8",
    theme_color: "#F5F8F8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
