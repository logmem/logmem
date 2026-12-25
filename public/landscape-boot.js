// Choose moving or still scenes before the first paint. The page ships still, so it also works without scripts.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.replace('ls-still', 'ls-in');
