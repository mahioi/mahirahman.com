

const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.craigslist.org" },
      { protocol: "https", hostname: "images.craigslist.org" },
      { protocol: "http", hostname: "**.craigslist.org" },
    ],
  },
};

export default nextConfig;
