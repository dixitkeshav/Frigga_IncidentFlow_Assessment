// Driver messages can contain credentials. Only return fixed, actionable messages.
export function diagnostic(error) {
  if (["querySrv", "queryTxt", "getaddrinfo"].includes(error.syscall)) {
    if (error.code === "ECONNREFUSED")
      return "DNS resolver refused the MongoDB lookup. Check network and DNS access.";
    if (["ENOTFOUND", "ENODATA"].includes(error.code))
      return "MongoDB DNS record missing. Check the cluster hostname.";
    return "MongoDB DNS lookup failed. Check network and DNS access.";
  }
  if (error.code === 18) return "MongoDB authentication failed. Check credentials and authSource.";
  if (error.code === 13) return "MongoDB denied the operation. Check database privileges.";
  if (error.code === "EADDRINUSE") return "The configured HTTP port is already in use.";
  if (error.name === "MongooseServerSelectionError")
    return "MongoDB is unreachable. Check network access and the cluster IP access list.";
  if (error.message === "Transactions required")
    return "MongoDB requires a replica set or sharded cluster.";
  return "Check configuration, MongoDB connectivity, indexes and database permissions.";
}
