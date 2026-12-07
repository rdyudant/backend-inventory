import jwt from 'jsonwebtoken';

export const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token == null) return res.sendStatus(401);
  jwt.verify(token, process.env.REFRESH_TOKEN_SECRET, (err, decoded) => {
    if (err) {
      console.error('JWT Error:', err.message);
      return res.sendStatus(403);
    }
    req.user = decoded.group;
    req.nik = decoded.username;
    next();
  });
};
