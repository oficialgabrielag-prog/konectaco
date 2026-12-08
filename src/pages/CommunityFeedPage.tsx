import React, { useState, useEffect } from 'react';
import { Post } from '../types';
import { d1Client } from '../lib/d1Client';
import { PostCard } from '../components/PostCard';
import { PostCreationBox } from '../components/PostCreationBox';

export const CommunityFeedPage: React.FC<{ communityId: string; currentUserId?: string | null }> = ({ communityId, currentUserId }) => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchPosts();
  }, [communityId]);

  const fetchPosts = async () => {
    setLoading(true);
    try {
      const res = await d1Client.posts.list(50, undefined, communityId, 0);
      if (res.error) throw res.error;
      const formatted = Array.isArray(res.data?.data) ? res.data.data : [];
      setPosts(formatted);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-20 text-center">A carregar feed...</div>;

  return (
    <div className="communities-page">
      <div className="communities-content max-w-3xl">
        <div className="communities-heading">
          <h1>Feed da Comunidade</h1>
        </div>
        <PostCreationBox communityId={communityId} onPostCreated={fetchPosts} />
        <div className="space-y-4 mt-4">
          {posts.map(post => (
            <PostCard key={post.id} post={post} currentUserId={currentUserId} />
          ))}
          {posts.length === 0 && <p className="text-center text-[#65676B] py-8">Sem publicações nesta comunidade.</p>}
        </div>
      </div>
    </div>
  );
};
