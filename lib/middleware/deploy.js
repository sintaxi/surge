
var helpers     = require('../util/helpers')
var client      = require('../util/client')
var localCreds  = require("../util/creds.js")
var surge       = require('../surge')
var surgeSDK    = require("surge-sdk")
var surgeStream = require("surge-stream")
var ProgressBar = require("progress")
var fs = require("fs")
var path = require("path")


module.exports = function(req, next){
  
  var progress = {}
  var progressDone = {}
  var ts = new Date().toJSON()


  var sdk = surgeSDK({
    endpoint: req.endpoint.format(),
    defaults: helpers.defaults
  }, surgeStream)


  /**
   * progress
   *
   * payload includes upload progress
   *
   */

  sdk.publish(req.project, req.domain, {
    "user":"token",
    "pass": req.creds.token
  }, {
    "version" : req.pkg.version,
    "file-count": req.fileCount,
    "project-size": req.projectSize,
    "cmd": req.configuration.cmd,
    "timestamp": ts,
    "stage": req.argv.s,
    "message": req.argv.m,
    "add": req.argv.a,
    "rem": req.argv.r,
    "ssl": req.ssl,
    "org": req.org,
    "user-agent": client.userAgent(req.pkg.version, req.argv, process.env, process.stdin.isTTY)
  }, req.argv)


  /**
   * skipped
   *
   * paths left out of the upload because they have no content: symlinks
   * that resolve to nothing (dangling, or looping) and fifos/sockets
   *
   */

  /**
   * single
   *
   * a single file publishes as a one-file project; local lists the files
   * the page uses that sit next to it and so stay behind
   *
   */

  .on("single", function(single){
    if (!single.local || !single.local.length) return
    var shown = single.local.slice(0, 5).join(", ")
    var more  = single.local.length > 5 ? " +" + (single.local.length - 5) + " more" : ""
    var them  = single.local.length === 1 ? "it" : "them"
    helpers.log(helpers.smart("left behind:").grey + " " + shown + more + (" - " + single.file + " uses " + them + "; publish its folder to include " + them).grey)
  })

  .on("skipped", function(paths){
    var shown = paths.slice(0, 5).join(", ")
    var more  = paths.length > 5 ? " +" + (paths.length - 5) + " more" : ""
    helpers.log(helpers.smart("skipped:").grey + " " + shown + more + " (nothing to publish)".grey)
  })


  /**
   * progress
   *
   * payload includes upload progress
   *
   */

  /**
   * carry
   *
   * files the domain's current revision already has stay on the server;
   * only the rest are uploaded. not emitted under 1 MB or for a domain
   * with nothing published yet - those upload everything. changed leaves
   * out files sent only because the server reads them (CORS, ROUTER), so
   * an unchanged project reads 0 (surge#621)
   *
   */

  .on("carry", function(payload){
    var total = payload.carried + payload.sent
    var changed = typeof payload.changed === "number" ? payload.changed : payload.sent
    helpers.log(helpers.smart("changed:").grey + " " + changed + " of " + total + " files" + (" (" + (total - changed) + " already published)").grey)
  })

  .on("progress", function(payload){
    try {

      // we have two different display for the progress bars
      var labels = {
        "upload": helpers.smart('upload:').grey,
           "cdn": helpers.smart('CDN:').grey,
       "encrypt": helpers.smart('encryption:').grey
      }
      var displays = {
        "upload": labels.upload + ' [:bar] :percent',
           "cdn": labels.cdn + ' [:bar] :percent',
       "encrypt": labels.encrypt + ' [:bar] :percent'
      }

      // in a log, one line per bar once it finishes
      if (!helpers.redraws()){
        if (!labels[payload.id] || progressDone[payload.id]) return
        if (payload.written < payload.total) return
        progressDone[payload.id] = true
        return helpers.log(labels[payload.id] + " done")
      }

      // create progress bar (if one doesnt exist)
      progress[payload.id] = progress[payload.id] || new ProgressBar(displays[payload.id], {
        complete: '=', incomplete: ' ', width: 25, total: payload.total
      })

      // clear file name on last update
      var file = payload.written >= payload.total ? "" : payload.file

      // refresh view
      if (!progressDone[payload.id]){
        if (payload.written / payload.total === 1) progressDone[payload.id] = true
        if (payload.written > payload.total) progressDone[payload.id] = true
        progress[payload.id].update(payload.written / payload.total)
      }

    } catch(e){}

  })


  /**
   * regionInfo
   *
   * payload includes information about surge edgenode regions
   *
   *   {
   *     nsDomain: "surge.world",
   *     regions: {
   *       "yyz":{ "ip": "159.203.50.177",   "country": "CA",  "city": "Toronto" },
   *       "jfk":{ "ip": "159.203.159.100",  "country": "US",  "city": "New York" },
   *       "sfo":{ "ip": "138.197.235.123",  "country": "US",  "city": "San Francisco" },
   *       "lhr":{ "ip": "46.101.67.123",    "country": "GB",  "city": "London" },
   *       "ams":{ "ip": "188.166.132.94",   "country": "NL",  "city": "Amsterdam" },
   *       "fra":{ "ip": "138.68.112.220",   "country": "DE",  "city": "Frankfurt" },
   *       "sgp":{ "ip": "139.59.195.30",    "country": "SG",  "city": "Singapore" },
   *       "blr":{ "ip": "139.59.50.135",    "country": "IN",  "city": "Bangalore" }
   *     }
   *   }
   *
   */

  // .on("progress", function(d){
  //   console.log(JSON.stringify(d))
  // })

  .on("info", function(payload){
    req.info = payload
    // helpers.displayServers(payload.instances)
    // helpers.displayPreview(payload)
    helpers.displayPublishInfo(payload, (req.configuration && req.configuration.platform) || "surge.sh")
  })


  /**
   * users
   *
   * payload includes list of collaborators
   *
   */  

  .on("users", function(payload){
    helpers.log(helpers.smart("users:").grey, payload.users.join(", "))
  })


  /**
   * cert
   *
   * payload includes information about SSL certificate
   *
   */  

  // .on("cert", function(payload){
  //   try{
  //     helpers.log(helpers.smart("encryption:").grey + " " + payload.data.issuer + " - " + (payload.data.altnames || []).join(", ") + ( " (" + payload.data.expiresInWords + ")").grey)
  //   } catch(e){
  //     helpers.space()
  //     helpers.log(helpers.smart("Error").red + (" - " + "please report error to support@surge.sh").grey)
  //     helpers.space()
  //   }
  // })

  // cert display lives in the verdicts box (tables.verdicts) — no server
  // emits "ssl" today, and a revived emitter must not double-print


  /**
   * collect
   *
   * payload includes information needed to subscribe to a plan that will then accept the upload
   *
   */

  .on("collect", function(payload){
    var msg = ("   " + payload.plan.name.underline + " plan requred. ").grey + ("$" + (payload.plan.amount / 100) + "/mo with a " + payload.plan.trial_period_days + " day trial").underline.grey
    helpers.log()
    if (payload.hasOwnProperty("perks")) {
      helpers.log(msg += "\n\n     Includes...".blue)
      payload.perks.forEach(function(perk){ helpers.log(("       - " + perk).blue); })
      helpers.log()
    } else {
      helpers.log(msg)
    }
    if (payload.checkout_url){
      helpers.log(("     Or pay in your browser: ").grey + payload.checkout_url.underline)
      helpers.log()
    }
    req.plan = payload.plan.name
    helpers.payment(req, payload.stripe_pk, payload.card)(function(paymentToken){
      sdk.plan({ 
        "plan": payload.plan.id, 
        "token": paymentToken, 
        "timestamp": ts 
      }, { "user": "token", "pass": req.creds.token }, function(errors, rsp){
        if (errors) {
          helpers.space()
          helpers.trunc("Error".red + " - troubles switching plan".grey)
          helpers.space()
        }else{
          helpers.space()
          helpers.trunc(rsp.msg.grey)
          helpers.space()
        }
      })
    })
  })


  /**
   * unauthenticated
   *
   */

  .on("unauthenticated", function(payload){
    helpers.space()
    helpers.trunc("Aborted".yellow + (" - local token has expired and cleared. please try again.").grey)
    helpers.space()
    localCreds(req.endpoint).set(null)
    process.exit(1)
  })


  /**
   * forbidden
   *
   */

  .on("forbidden", function(payload){
    helpers.space()
    // the server sends a precise reason header when it has one; the
    // stream falls back to the literal "Forbidden" when it doesn't
    var msg = (payload && payload !== "Forbidden")
      ? payload
      : "you do not have permission to publish to " + req.domain.underline
    helpers.trunc("Aborted".yellow + (" - " + msg).grey)
    helpers.space()
    process.exit(1)
  })


  /**
   * ratelimited
   *
   * too many publishes in the window — the reason includes when to retry
   *
   */

  .on("ratelimited", function(payload){
    helpers.space()
    helpers.trunc("Aborted".yellow + (" - " + payload).grey)
    helpers.space()
    process.exit(1)
  })


  /**
   * error (depricated)
   *
   * payload includes information needed to display compile errors to user
   *
   */

  .on("error", function(payload){
    // three payload shapes arrive here: a compile error (filename/stack/
    // lineno), a server abort ({ error: { message } } only), and a raw
    // transport Error (no .error at all). Only the first is a compile
    // error — the rest get the standard Aborted line.
    var err = (payload && payload.error) || payload || {}
    if (err.filename && err.stack){
      console.log()
      console.log()
      helpers.log("   Processing Error:".yellow, err.filename).log()
      console.log(helpers.stacktrace(err.stack, { lineno: err.lineno }))
      helpers.log()
      console.log("  ", err.message)
      console.log()
      req.status = req.status || "Compile Error"
    } else {
      helpers.space()
      helpers.trunc("Aborted".yellow + (" - " + (err.message || "deployment failed. please try again.")).grey)
      helpers.space()
    }
    process.exit(1)
  })


  /**
   * fail
   *
   * the deployment has failed
   *
   */

  .on("fail", function(obj){
    console.log()
    console.log()
    helpers.trunc("Error".red + " - Deployment did not succeed.".grey)
    helpers.space()
    process.exit(1)
  })


  /**
   * success
   *
   * the deployment has failed
   *
   */

  .on("success", function(){
    helpers.space()
    if (req.argv.stage){
      helpers.trunc("Success!".green + (" - Preview available at " + (req.info.metadata.preview).underline).grey)
    } else {
      // a publish naming an org (acme:<domain>) says whose the domain is
      var owner = req.info && req.info.owner && req.info.owner.org
      helpers.trunc("Success!".green + (" - Published to " + (req.domain).underline).grey + (owner ? (" (owned by " + owner + ")").grey : ""))
    }
    helpers.space()

    // persist the domain as the project identity - the next bare publish
    // (and every other [<domain>] slot) resolves from it. never overwrite.
    // a single file has no project directory to carry it
    if (!req.singleFile) try {
      var cnamePath = path.join(req.project, "CNAME")
      if (!fs.existsSync(cnamePath)){
        fs.writeFileSync(cnamePath, req.domain + "\n")
        var rel = path.relative(process.cwd(), cnamePath)
        if (rel.indexOf("..") === 0) rel = cnamePath
        helpers.trunc(("domain written to " + rel).grey)
        helpers.space()
      }
    } catch(e) {}
    var robots = helpers.robotsNotice(req)
    if (robots){
      helpers.trunc(robots.grey)
      helpers.space()
    }
    // the one message the server wants the user to see — nothing else
    // prints below the publish result
    if (req.info && req.info.cta){
      helpers.trunc(req.info.cta.grey)
      helpers.space()
    }

    // the project now matches this revision: record it as the base the
    // next pull compares against (.surge/base.json). Silent either way -
    // the publish is done, and without a base a pull is only more careful
    var rev = req.info && req.info.metadata && req.info.metadata.rev
    if (req.singleFile || !rev || typeof sdk.record !== "function") return next()
    sdk.record(req.project, req.domain, rev, { "user": "token", "pass": req.creds.token }, function(){
      return next()
    })
  })


}
