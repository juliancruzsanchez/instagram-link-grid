import PostCard from "@/components/PostCard";
import { getPublicPosts } from "@/lib/data";

export const revalidate = 60;

export default async function LinksPage() {
  const posts = await getPublicPosts();

  return (
    <main className="shell">
      <div className="grid-head">
        <h1>@yourbrand</h1>
        <span>{posts.length} posts</span>
      </div>
      <div className="grid">
        {posts.map((post) => (
          <PostCard key={post.igMediaId} post={post} />
        ))}
      </div>
    </main>
  );
}