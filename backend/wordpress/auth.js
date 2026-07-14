function basicAuth(username, applicationPassword) {
  if (!username || !applicationPassword) throw new Error('WORDPRESS_USERNAME and WORDPRESS_APPLICATION_PASSWORD are required.');
  return `Basic ${Buffer.from(`${username}:${applicationPassword.replace(/\s+/g, '')}`).toString('base64')}`;
}
module.exports = { basicAuth };
