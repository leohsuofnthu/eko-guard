import { useEffect, useState } from 'react';

import { fetchRankFeed, type RankFeed } from '../services/rankFeed';

/** Loads the ranked list once. `feed` stays null when there is none, and `loaded` says the answer is final. */
export function useRankFeed(): { feed: RankFeed | null; loaded: boolean } {
  const [feed, setFeed] = useState<RankFeed | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchRankFeed(controller.signal).then((f) => {
      if (controller.signal.aborted) return;
      setFeed(f);
      setLoaded(true);
    });
    return () => controller.abort();
  }, []);

  return { feed, loaded };
}
