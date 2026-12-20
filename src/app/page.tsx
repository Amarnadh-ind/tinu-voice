import Studio from "@/components/Studio";

// Static page; everything live happens in the browser.
export default function Home() {
  return <Studio repoUrl={process.env.NEXT_PUBLIC_REPO_URL} />;
}
