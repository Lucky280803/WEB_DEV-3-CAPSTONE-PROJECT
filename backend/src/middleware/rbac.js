/**
 * Role-Based Access Control (RBAC) middleware factory.
 * Restricts route access to users whose role is in allowedRoles.
 * @param {...string} allowedRoles
 */
function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Forbidden: requires role (${allowedRoles.join(' or ')})`,
      });
    }
    return next();
  };
}

module.exports = { requireRoles };
