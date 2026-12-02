"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { firebaseAuth, firebaseIsConfigured } from "@/lib/firebase/client";
import type { FirebasePublicConfig } from "@/lib/firebase/client";
import { displayHost, validateTargetUrl } from "@/lib/urls";
import { apiUrl } from "@/lib/base-path";
import type { Post } from "@/lib/posts";
import { MOCK_POSTS } from "@/lib/mock-data";

type Filter = "all" | "needs-link" | "hidden";


export default function AdminGallery({
  config,
  mock,
}: {
  config: FirebasePublicConfig;
  mock?: boolean;
}) {
  /** Development mode: show the gallery without signing in. */
  const MOCK = mock === true;

  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const load = useCallback(async (idToken: string) => {
    if (MOCK) {
      setPosts(MOCK_POSTS);
      return;
    }
    const response = await fetch(apiUrl("/api/posts"), {
      headers: { Authorization: "Bearer " + idToken },
    });
    const payload = (await response.json()) as { posts?: Post[]; error?: string };
    if (!response.ok) {
      setError(payload.error ?? "Could not load the posts.");
      return;
    }
    setPosts(payload.posts ?? []);
  }, []);

  useEffect(() => {
    if (MOCK) {
      setToken("mock");
      setPosts(MOCK_POSTS);
      return;
    }
    const auth = firebaseAuth(config);
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setToken(null);
        setPosts([]);
        return;
      }
      const idToken = await user.getIdToken();
      setToken(idToken);
      await load(idToken);
    });
    return unsubscribe;
  }, [load]);

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const auth = firebaseAuth(config);
      if (!auth) {
        setError("Firebase is not configured for this deployment.");
        return;
      }
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setError("That email and password do not match.");
    }
  }

  const save = useCallback(
    async (post: Post, fields: { targetUrl?: string; visible?: boolean }) => {
      if (!token) return;
      const response = await fetch(apiUrl("/api/posts/" + encodeURIComponent(post.igMediaId)), {
        method: "PATCH",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(fields),
      });
      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok) {
        setError(payload.error ?? "Could not save.");
        return;
      }
      setError(null);
      setPosts((current) =>
        current.map((item) =>
          item.igMediaId === post.igMediaId
            ? { ...item, ...(fields.targetUrl !== undefined ? { targetUrl: fields.targetUrl } : {}), ...(fields.visible !== undefined ? { visible: fields.visible } : {}) }
            : item,
        ),
      );
    },
    [token],
  );

  async function handleSaveUrl(post: Post, raw: string) {
    const validation = validateTargetUrl(raw);
    if (!validation.ok) {
      setError(validation.reason);
      return;
    }
    if (validation.url === post.targetUrl) return;
    await save(post, { targetUrl: validation.url });
  }

  async function handleSync() {
    if (!token) return;
    if (MOCK) {
      setStatus("Sync is disabled in mock mode.");
      return;
    }
    setBusy(true);
    setStatus("Syncing...");
    try {
      const response = await fetch(apiUrl("/api/sync"), {
        method: "POST",
        headers: { Authorization: "Bearer " + token },
      });
      const payload = (await response.json()) as {
        fetched?: number;
        created?: number;
        updated?: number;
        error?: string;
      };
      if (!response.ok) {
        setError(payload.error ?? "Sync failed.");
      } else {
        setStatus(
          "Synced " +
            (payload.fetched ?? 0) +
            " posts (" +
            (payload.created ?? 0) +
            " new, " +
            (payload.updated ?? 0) +
            " updated)",
        );
        await load(token);
      }
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(
    () => ({
      total: posts.length,
      linked: posts.filter((post) => post.targetUrl && post.visible).length,
      needsLink: posts.filter((post) => !post.targetUrl).length,
      hidden: posts.filter((post) => !post.visible).length,
    }),
    [posts],
  );

  const visiblePosts = useMemo(() => {
    if (filter === "needs-link") return posts.filter((post) => !post.targetUrl);
    if (filter === "hidden") return posts.filter((post) => !post.visible);
    return posts;
  }, [posts, filter]);

  if (!firebaseIsConfigured(config) && !MOCK) {
    return (
      <div className="login">
        <h1 style={{ fontSize: 15, margin: 0 }}>Admin</h1>
        <p className="note">
          Firebase is not configured for this deployment. Set FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN
          and FIREBASE_PROJECT_ID in wrangler.jsonc, add the ADMIN_EMAIL secret, then rebuild.
        </p>
      </div>
    );
  }

  if (!token) {
    return (
      <form className="login" onSubmit={handleSignIn}>
        <h1 style={{ fontSize: 15, margin: 0 }}>Admin</h1>
        <p className="note">Sign in to manage the links.</p>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="username"
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
        />
        {error ? <p className="err">{error}</p> : null}
        <button className="btn" type="submit">
          Sign in
        </button>
      </form>
    );
  }

  return (
    <div>
      <div className="admin-bar">
        <div>
          <h1>Instagram posts</h1>
          <div className="sub">
            {counts.total} synced · {counts.linked} linked · {counts.needsLink} without a link
          </div>
        </div>
        <div style={{ flex: 1 }} />
        <div className="chips">
          <button
            className="chip"
            aria-pressed={filter === "all"}
            onClick={() => setFilter("all")}
          >
            All
          </button>
          <button
            className="chip"
            aria-pressed={filter === "needs-link"}
            onClick={() => setFilter("needs-link")}
          >
            Needs a link
          </button>
          <button
            className="chip"
            aria-pressed={filter === "hidden"}
            onClick={() => setFilter("hidden")}
          >
            Hidden
          </button>
        </div>
        <button className="btn" onClick={handleSync} disabled={busy}>
          {busy ? "Syncing..." : "Sync now"}
        </button>
        <button className="btn ghost" onClick={() => {
          const auth = firebaseAuth(config);
          if (auth) void signOut(auth);
        }}>
          Sign out
        </button>
      </div>

      {status ? <p className="note">{status}</p> : null}
      {error ? <p className="err">{error}</p> : null}

      <div className="cards">
        {visiblePosts.map((post) => (
          <article className="acard" key={post.igMediaId}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.imageUrl} alt={post.caption || "Instagram post"} />
            <div className="cap">{post.caption || "No caption"}</div>
            <div className="date">
              {post.publishedAt ? post.publishedAt.slice(0, 10) : "No date"}
            </div>
            <input
              aria-label={"Destination URL for " + (post.caption || post.igMediaId)}
              defaultValue={post.targetUrl}
              placeholder="Paste the destination URL"
              onBlur={(event) => handleSaveUrl(post, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
            <div className="cardfoot">
              <span
                className={
                  "badge " +
                  (!post.targetUrl ? "none" : post.visible ? "linked" : "hidden")
                }
              >
                {!post.targetUrl
                  ? "no link"
                  : post.visible
                    ? "linked · " + displayHost(post.targetUrl)
                    : "hidden"}
              </span>
              <div className="menu">
                <button
                  aria-label={"Actions for " + (post.caption || post.igMediaId)}
                  onClick={() => setMenuFor(menuFor === post.igMediaId ? null : post.igMediaId)}
                >
                  ···
                </button>
                {menuFor === post.igMediaId ? (
                  <ul>
                    <li>
                      <button
                        onClick={() => {
                          setMenuFor(null);
                          void save(post, { visible: !post.visible });
                        }}
                      >
                        {post.visible ? "Hide from the grid" : "Show on the grid"}
                      </button>
                    </li>
                    <li>
                      <button
                        onClick={() => {
                          setMenuFor(null);
                          void navigator.clipboard.writeText(post.targetUrl);
                        }}
                      >
                        Copy the link
                      </button>
                    </li>
                    <li>
                      <button
                        onClick={() => {
                          setMenuFor(null);
                          window.open(post.permalink, "_blank", "noopener");
                        }}
                      >
                        Open the Instagram post
                      </button>
                    </li>
                  </ul>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}