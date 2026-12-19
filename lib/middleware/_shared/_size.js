var helpers     = require("../../util/helpers")
var fs          = require("fs")
var path        = require("path")
var Ignore      = require("ignore")
var surgeIgnore = require("surge-ignore")

function humanFileSize(bytes, si) {
    var thresh = si ? 1000 : 1024;
    if(bytes < thresh) return bytes + ' bytes';
    var units = si ? ['kB','MB','GB','TB','PB','EB','ZB','YB'] : ['KB','MB','GB','TB','PB','EB','ZB','YB'];
    var u = -1;
    do {
        bytes /= thresh;
        ++u;
    } while(bytes >= thresh);
    return bytes.toFixed(1)+' '+units[u];
}

// counts what surge-stream packs: symlinks are followed to their content,
// a link that resolves to nothing (dangling, or back to an ancestor) and
// fifos/sockets/devices are left out, as the upload skips them
function walkDir(dir, ig, prefix, stats, ancestors) {
  var entries = fs.readdirSync(dir)
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i]
    var fullPath = path.join(dir, entry)
    var relativePath = prefix ? prefix + "/" + entry : entry
    var stat = fs.lstatSync(fullPath)
    var isLink = stat.isSymbolicLink()
    if (isLink) {
      try {
        stat = fs.statSync(fullPath)
      } catch (e) {
        continue
      }
    }

    if (stat.isDirectory()) {
      if (ig.ignores(relativePath + "/")) continue
      var realPath = isLink
        ? fs.realpathSync.native(fullPath)
        : path.join(ancestors[ancestors.length - 1], entry)
      if (ancestors.indexOf(realPath) !== -1) continue
      walkDir(fullPath, ig, relativePath, stats, ancestors.concat(realPath))
    } else if (stat.isFile()) {
      if (!ig.ignores(relativePath)) {
        stats.fileCount++
        stats.totalSize += stat.size
      }
    }
  }
}

module.exports = function(req, next){
  req.projectSize = 0
  req.fileCount = 0

  // a single file is the whole project
  if (req.singleFile){
    req.projectSize = fs.statSync(req.singleFile).size
    req.fileCount = 1
    helpers.log(helpers.smart('size:').grey + " 1 file, " + humanFileSize(req.projectSize))
    return next()
  }

  // Create ignore filter with default surge rules
  var ig = Ignore().add(surgeIgnore)

  // Load .surgeignore if it exists
  var surgeignorePath = path.join(req.project, ".surgeignore")
  if (fs.existsSync(surgeignorePath)) {
    ig.add(fs.readFileSync(surgeignorePath, "utf8"))
  }

  // Walk directory and collect stats
  var stats = { fileCount: 0, totalSize: 0 }
  walkDir(req.project, ig, "", stats, [fs.realpathSync.native(req.project)])

  req.projectSize = stats.totalSize
  req.fileCount = stats.fileCount

  helpers.log(helpers.smart('size:').grey + " " + req.fileCount + " files, " + humanFileSize(req.projectSize))
  next()
}
