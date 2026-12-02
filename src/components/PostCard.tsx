import { displayHost } from "@/lib/urls";
import type { Post } from "@/lib/posts";

export default function PostCard({ post }: { post: Post }) {
  const host = displayHost(post.targetUrl);
  return (
    <a
      className="tile"
      href={post.targetUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={post.caption || host}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={post.imageUrl} alt={post.caption || host} loading="lazy" />
      <span className="host">{host}</span>
    </a>
  );
}