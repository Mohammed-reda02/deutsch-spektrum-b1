// The commit Vercel is currently serving; open tabs compare it to know when to reload.
module.exports = (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=30");
  res.status(200).json({ sha: process.env.VERCEL_GIT_COMMIT_SHA || "" });
};
