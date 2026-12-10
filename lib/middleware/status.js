var helpers = require("../util/helpers")
var surgeSDK = require("surge-sdk")

// "in 21h" / "in 40m" / "in 1m"
var retryIn = function(at){
  var minutes = Math.max(1, Math.ceil((at - Date.now()) / 60000))
  if (minutes < 60) return "in " + minutes + "m"
  return "in " + Math.round(minutes / 60) + "h"
}

module.exports = function(req, next){

  var sdk = surgeSDK({
    endpoint: req.endpoint.format(),
    defaults: helpers.defaults
  })

  // who owns it, for anyone who holds it (plans/transfer.md); a domain
  // you don't hold just doesn't get the line
  var owned = null
  var ownerLine = function(){
    if (!owned || !owned.owner) return
    var o = owned.owner
    if (o === "someone else") return helpers.trunc(("owned by someone else").grey)
    if (o.org) return helpers.trunc(("owned by " + o.org.slug + (o.org.name && o.org.name !== o.org.slug ? " (" + o.org.name + ")" : "")).grey)
    if (o.account) return helpers.trunc(("owned by you (" + o.account + ")").grey)
  }

  // no default handlers here: their 403 would end status for a domain
  // that only isn't held
  var plain = surgeSDK({ endpoint: req.endpoint.format() })
  plain.owner(req.domain, { user: "token", pass: req.creds.token }, function(error, reply){
    owned = error ? null : reply
    show()
  })

  var show = function(){
  sdk.status(req.domain, { user: "token", pass: req.creds.token }, function(error, reply){
    if (error) return next(error)
    helpers.space()
    var done = next
    next = function(){ ownerLine(); return done.apply(null, arguments) }

    if (reply.status === "live"){
      var scheme = reply.https ? "https://" : "http://"
      helpers.trunc((req.domain).underline + " is " + "live".green + (" - " + scheme + req.domain).grey)
      return next()
    }

    // published, waiting only on the account's email verification
    if (reply.status === "ready"){
      helpers.trunc((req.domain).underline + " is " + "ready".yellow + " - serves once you verify your email (`surge verify` resends the link)".grey)
      return next()
    }

    // retryAt: issuance is holding after failed attempts - still ours,
    // so the line only says when the next one is
    if (reply.status === "securing"){
      var when = reply.retryAt ? Date.parse(reply.retryAt) : NaN
      var doing = isNaN(when) ? "provisioning the certificate" : "next attempt " + retryIn(when)
      helpers.trunc((req.domain).underline + " is " + "securing".yellow + (" - " + doing + ". No action needed.").grey)
      return next()
    }

    // waiting on dns — the one action there ever is. the A records are
    // already right when the only thing off is a AAAA left at a previous
    // host: name just that record instead of the ones they already have
    var aaaa = (reply.records && reply.records.aaaa) || []
    if (reply.reason === "aaaa" && aaaa.length){
      helpers.trunc((req.domain).underline + " is " + "waiting on dns".yellow + " - remove the AAAA record:".grey)
      helpers.space()
      aaaa.forEach(function(address){ helpers.trunc(("  AAAA      " + address).grey) })
      return next()
    }
    helpers.trunc((req.domain).underline + " is " + "waiting on dns".yellow + " - point your DNS at surge:".grey)
    helpers.space()
    helpers.trunc(("  CNAME     " + reply.records.cname).grey)
    helpers.trunc(("  A (apex)  " + reply.records.a.join(", ")).grey)
    if (aaaa.length) helpers.trunc(("  AAAA      remove").grey)
    return next()
  })
  }

}
