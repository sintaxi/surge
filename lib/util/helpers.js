var colors      = require("colors")
var surgeSDK    = require("surge-sdk")
var https       = require("https")
var localCreds  = require("./creds.js")
var os          = require('os')
var fs          = require("fs")
var path        = require("path")
var url         = require("url")
var urlAddy     = require("url-parse-as-address")
var read        = require("read")
var isDomain    = require("is-domain")
var s           = 0
var pkg         = require("../../package.json")

var url         = require("url")
var Table       = require("cli-table3")
var prompts     = require("prompts")

var tableRevisions = require("./table-revision.js")
var tableRegions = require("./table-regions.js")
var tables = require("./tables.js")


exports.read = read


var sig = '[' + 'surge'.cyan + ']'
sig = null


var reset = exports.reset = function(){
  s = 0
}

var show = exports.show = function(){
  process.stdout.write(s.toString())
}


var space = exports.space = function(d){
  if (s === 0){
    s++
    console.log()
  }
}

var span = exports.gap = function(){
  s = 1
}

var log = exports.log = function(){
  var args = Array.prototype.slice.call(arguments)
  args.unshift(sig)
  args = args.filter(function(n){ return n != undefined });
  console.log.apply(console, args)
  s = 0
  return this
};

var hr = exports.hr = function(){
  return console.log()
};

var smart = exports.smart = function(str){
  var difference = 16 - str.length
  var rsp = ""
  for(var i=0; i < difference; i++){
    rsp += " "
  }
  return rsp + str
}

var shortsmart = exports.shortsmart = function(str){
  var difference = 12 - str.length
  var rsp = ""
  for(var i=0; i < difference; i++){
    rsp += " "
  }
  return rsp + str
}

var trunc = exports.trunc = function(arg){
  log("   " + arg)
  s = 0
  return this
}


exports.stacktrace = function(str, options){
  var lineno  = options.lineno  || -1
  var context = options.context || 8
  var context = context = context / 2
  var lines   = (os.EOL + str).split(os.EOL)
  var start   = Math.max(lineno - context, 1)
  var end     = Math.min(lines.length, lineno + context)

  if(lineno === -1) end = lines.length

  var pad     = end.toString().length

  var context = lines.slice(start, end).map(function(line, i){
    var curr = i + start
    return (curr == lineno ? ' > ' : '   ')
      + Array(pad - curr.toString().length + 1).join(' ')
      + curr
      + '| '
      + line
  }).join(os.EOL)

  return context
}

var fetchAccount = exports.fetchAccount = function(endpoint){

  return function(email, pass, callback){
    var sdk = surgeSDK({
      endpoint: endpoint.format()
    })

    sdk.account({ user: "token", pass: pass || "" }, function(error, account){
      if (error) {
        if (error.status === 417) {
          space()
          trunc("Aborted".yellow + " - your client requires upgrade".grey)
          space()
          process.exit(1)
        } else if (error.status === 503) {
          space()
          trunc("Error".red + " - Deployment endpoint temporarily unreachable".grey)
          space()
          process.exit(1)
        } else if (error.status === 404) {
          return callback(null)
        } else {
          return callback(error)
        }
      } else {
        return callback(null, account)
      }
    })
  }
}


var displayErrors = exports.displayErrors = function(error){
  error.messages.forEach(function(m){ trunc("Error".red + (" - " + m).grey); })
}


var fetchToken = exports.fetchToken = function(endpoint){

  return function(email, pass, callback){
    var sdk = surgeSDK({
      endpoint: endpoint.format()
    })

    sdk.token({ user: email, pass: pass || "" }, { msg: "login from " + os.hostname() }, function(error, creds){
      if (error) {
        if (error.status === 417) {
          console.log()
          console.log("     Update Required".yellow, "-", error.messages ? error.messages.join(", ") : "")
          console.log()
          process.exit(1)
        } else if (error.status === 401) {
          return callback(error, null)
        } else {
          return callback(error)
        }
      } else {
        try {
          localCreds(endpoint).set(email, creds.pass.replace(os.EOL, ""))
          return callback(null, { email: email, token: creds.pass })
        } catch(e) {
          return callback({"messages": ["password required"]})
        }
      }
    })
  }
}

var pattern = /^((([a-z]|\d|[!#\$%&'\*\+\-\/=\?\^_`{\|}~]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])+(\.([a-z]|\d|[!#\$%&'\*\+\-\/=\?\^_`{\|}~]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])+)*)|((\x22)((((\x20|\x09)*(\x0d\x0a))?(\x20|\x09)+)?(([\x01-\x08\x0b\x0c\x0e-\x1f\x7f]|\x21|[\x23-\x5b]|[\x5d-\x7e]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])|(\\([\x01-\x09\x0b\x0c\x0d-\x7f]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF]))))*(((\x20|\x09)*(\x0d\x0a))?(\x20|\x09)+)?(\x22)))@((([a-z]|\d|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])|(([a-z]|\d|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])([a-z]|\d|-|\.|_|~|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])*([a-z]|\d|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])))\.)+(([a-z]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])|(([a-z]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])([a-z]|\d|-|\.|_|~|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])*([a-z]|[\u00A0-\uD7FF\uF900-\uFDCF\uFDF0-\uFFEF])))\.?$/i

// where a person claims a transfer or invite code in a browser: the auth
// hub of the platform this cli publishes to (auth.surge.sh)
exports.claimLink = function(req, code){
  var platform = (req && req.configuration && req.configuration.platform) || "surge.sh"
  return "https://auth." + platform + "/claim/" + encodeURIComponent(code)
}

// a project's robots.txt is never served on a platform subdomain - the edge
// answers Disallow for every <name>.surge.sh - so a publish that carries one
// there says so once, instead of the file looking like a stale cache
exports.robotsNotice = function(req){
  var platform = (req && req.configuration && req.configuration.platform) || "surge.sh"
  var domain = String((req && req.domain) || "").toLowerCase()
  // a preview is never indexed on any domain; nothing to say about it
  if (!req || req.singleFile || !req.project || (req.argv && req.argv.stage)) return null
  if (domain.slice(-(platform.length + 1)) !== "." + platform) return null
  try {
    if (!fs.statSync(path.join(req.project, "robots.txt")).isFile()) return null
  } catch(e) { return null }
  return "robots.txt is ignored on *." + platform + " - use a custom domain"
}

// an env var counts as set unless it is empty, "false" or "0"
var envOn = function(name){
  var val = process.env[name]
  return !!val && !/^(false|0)$/i.test(val)
}

// a prompt needs someone to answer it. stdin that is not a terminal (CI,
// agents, pipes, </dev/null) means nobody will, and so does CI being set -
// docker -t, ssh -t and some agent harnesses fake a terminal with nobody
// at it. returns why nobody can answer, or null when prompting is fine.
// an embedder passing its own input stream answers for itself, and
// SURGE_INTERACTIVE=1 answers from piped stdin anyway (the test suite).
exports.nobodyToAsk = function(req){
  if (envOn("SURGE_INTERACTIVE")) return null
  if (req.configuration && req.configuration.input) return null
  if (envOn("CI")) return "CI is set, so nobody to ask"
  // git bash's default window (mintty) hands node a pipe, not a console,
  // with a person at it - untested here, so mintty keeps prompting and
  // only CI stops it
  if (process.env.TERM_PROGRAM === "mintty") return null
  if (!process.stdin.isTTY) return "no terminal to ask"
  return null
}

// progress bars redraw one stderr line in place. a log can't redraw, so
// with CI set (CircleCI and others hand node a pty) or stderr not a
// terminal, each bar is one line printed when it finishes instead
exports.redraws = function(){
  return !envOn("CI") && !!process.stderr.isTTY
}

// the prompt-less abort. stderr, so an agent or pipeline capturing the
// output sees why it stopped
exports.unasked = function(msg){
  console.error()
  console.error("   " + "Aborted".yellow + (" - " + msg).grey)
  console.error()
  process.exit(1)
}

exports.loginForm = function(req, callback){

  var count = 0

  var abort = function(msg){
    console.log()
    console.log("   " + "Aborted".yellow + (" - " + msg).grey)
    console.log()
    process.exit(1)
  }

  var promptEmail = function(suggestion, cb){
    req.read({
      silent: false,
      prompt: smart("email:").grey,
      default: suggestion,
      edit: true,
      terminal: req.configuration.terminal,
      output: req.configuration.output,
      input: req.configuration.input
    }, function(err, answer){
      if (answer === undefined) {
        console.log()
        return abort("Not authenticated.".grey)
      }
      // agents answer "email=you@x.com" - valid, but it is never their
      // mailbox, so offer the address back without the prefix
      if (/^[a-z_]+=/i.test(answer)){
        return promptEmail(answer.replace(/^[a-z_]+=/i, ""), cb)
      }
      if (!pattern.test(answer)){
        return promptEmail(answer, cb)
      } else {
        req.email = answer
        return cb()
      }
    })
  }


  var promptPassword = function(cb){
    var out = req.configuration.output
    s = 0
    if (out) out.isTTY = false
    read({
      prompt: smart("password:").grey,
      silent: true,
      edit: false,
      output: out,
      input: req.configuration.input
    }, function(err, password){
      if (password === undefined){
        console.log()
        return abort("Not authenticated.".grey)
      } 
      fetchToken(req.endpoint)(req.email, password, function(err, obj){
        if (err) {
          // a transport failure carries no status — retrying the password
          // can't fix the network, and the reprompt reads as "wrong password"
          if (!err.status){
            console.log()
            return abort("Unable to reach the Surge API. Check your network and try again.".grey)
          }
          count++
          if (err.hasOwnProperty("details") && err["details"].hasOwnProperty("email")) {
            if (err.messages && err.messages.length) abort(err.messages.join(", "))
            process.exit(1)
          }
          if (count >=3) {
            req.read({
              prompt: smart("forgot?").grey,
              default: "yes",
              terminal: req.configuration.terminal,
              output: req.configuration.output,
              input: req.configuration.input
            }, function(err, reply){
              if (reply == "yes" || reply == "y" || reply == "Y") {
                var sdk = surgeSDK({ endpoint: req.endpoint.format ? req.endpoint.format() : req.endpoint })
                sdk.reset(req.email, function(error, result){
                  if (error) {
                    console.log()
                    if (error.status) {
                      trunc("Oops".red + " - something went wrong trying to reset your password.".grey)
                    } else {
                      trunc("Unable to reach the Surge API.".red + " Check your network and try again.".grey)
                    }
                    console.log()
                    process.exit(1)
                  } else {
                    console.log()
                    trunc("Password Recovery".yellow + " - reset instructions sent to ".grey + req.email.green)
                    console.log()
                    process.exit(1)
                  }
                })
              } else {
                console.log()
                trunc("Aborted".yellow + (" - No password reset sent to " + req.email.underline + ".").grey)
                console.log()
                process.exit(1)
              }
            })
          } else {
            return promptPassword()
          }
        } else {
          // req.creds = localCreds(req.argv.endpoint || req.config.endpoint || 'surge.' + req.config.platform).set(obj.email, obj.token)
          return callback({
            email: obj.email, 
            token: obj.token
          })
        }
      })
    })
  }

  promptEmail("", function(){
    promptPassword(function(token){
      console.log("token", token)
      console.log("hi", req.email)
    })
  })

}


// card tokenization goes straight to stripe (the card never touches the
// surge api), so this is the one HTTP call that cannot ride the sdk.
// callback receives (statusCode, parsedBody); statusCode 0 means the
// request itself failed.
var stripeTokens = function(stripe_pk, params, callback){
  var body = params.toString()
  var request = https.request({
    hostname: "api.stripe.com",
    path: "/v1/tokens",
    method: "POST",
    auth: stripe_pk + ":",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": Buffer.byteLength(body)
    }
  }, function(response){
    var chunks = []
    response.on("data", function(chunk){ chunks.push(chunk) })
    response.on("end", function(){
      var data
      try { data = JSON.parse(Buffer.concat(chunks).toString()) } catch(e) { data = {} }
      callback(response.statusCode, data)
    })
  })
  request.on("error", function(){ callback(0, {}) })
  request.write(body)
  request.end()
}

exports.payment = function(req, stripe_pk, existing){

  var abort = function(msg){
    if (req.plan){
      console.log()
      try{
        console.log("   " + "Aborted".yellow + " - You remain on the ".grey + req.subscription.plan.name.underline.grey + " plan.".grey)    
      }catch(e) {
        console.log("   " + "Aborted".yellow + " - No charge processed.".grey)  
      }
    } else {
      console.log()
      console.log("   " + "Aborted".yellow + " - Changed not made.".grey)
    }
    console.log()
    process.exit(1)
  }

  function card(cc, ep, cv, cb){
    read({
      silent: false,
      prompt: smart("card number:").grey,
      default: cc,
      edit: true,
    }, function(er, cc){
      if (cc === undefined){
        console.log()
        return abort("Plan not changed.")
      } 
      read({
        prompt: smart("exp (mo/yr):").grey,
        default: ep,
        edit: true,
      }, function(er, ep){
        if (ep === undefined){
          console.log()
          return abort("Plan not changed.")
        } 
        read({
          prompt: smart("cvc:").grey,
          default: cv,
          edit: true,
        }, function(er, cv){
          if (cv === undefined){
            console.log()
            return abort("Plan not changed.")
          } 
          // expiries arrive as 06/29, 0629, 6/29, 06-29, 06/2029 — stripe
          // wants month and year apart, so normalize rather than assume
          // the slash
          var digits = String(ep).replace(/[^0-9]/g, "")
          var yearLen = digits.length >= 5 ? 4 : 2
          var expMonth = digits.slice(0, digits.length - yearLen)
          var expYear = digits.slice(digits.length - yearLen)

          if (!expMonth || parseInt(expMonth) < 1 || parseInt(expMonth) > 12){
            log()
            log("   " + "Expiration must be month and year, like 06/29.".grey)
            log()
            return card(cc, ep, cv, cb)
          }

          var params = new URLSearchParams()
          params.append('card[number]', cc)
          params.append('card[exp_month]', expMonth)
          params.append('card[exp_year]', expYear)
          params.append('card[cvc]', cv)

          stripeTokens(stripe_pk, params, function(status, data){
            if (status >= 200 && status < 300) return cb(data.id)

            if (status == 417){
              space()
              trunc("Update Required".yellow, "-", data)
              space()
              process.exit(1)
            } else if (status == 401){
              console.log(data)
            } else if (status == 402){
              var msg
              if (data.hasOwnProperty("error")){
                msg = data["error"]["message"]
              } else {
                msg = "Card appears to be invalid. Please try again."
              }
              log()
              log("  ", msg.grey)
              log()
              return card(cc, ep, cv, cb)
            } else {
              log()
              req.plan
                ? log(("   Enter payment info to change to the " + req.plan.underline + " plan.").grey)
                : log(("   Enter payment method to be used").grey)
              log()
              return card(cc, ep, cv, cb)
            }
          })

        })
      })
    })
  }

  if (existing !== null) {

    return function(callback){
      var prompt = req.plan
        ? ("   Change to the " + req.plan.underline + " plan using " +  existing.brand.underline.grey + " ending in ".grey + existing.last4.underline.grey + "?".grey).grey
        : ("   Use " +  existing.brand.underline + " ending in ".grey + existing.last4.underline.grey + "?".grey).grey

      read({
        prompt: prompt,
        default: "yes",
        edit: true
      }, function(err, reply){
        if (err){
          console.log()
          return abort("whatever")
        } 

        if (reply === undefined){
          console.log()
          return abort("Plan not changed.")
        } 
        if (["Y", "y", "Yes", "yes"].indexOf(reply) !== -1){
          return callback(null)
        } else {
          //log()
          //log("   Enter new payment method.".grey)
          log()
          return card("", "", "", callback)
        }
      })
    }
  } else {
    return function(callback){
      //log()

      if (req.plan){
        log(("   Enter payment info to change to the " + req.plan.underline + " plan.").grey)
      } else {
        //log()
        log(("   Enter payment method to be used").grey)
      }
      
      log()
      card("", "", "", callback)
    }
  }

}

exports.displayAudience = function(data){
  var table = tables.audience(data)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayAudit = function(data){
  var table = tables.audit(data)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayManifest = function(data, domain){
  var table = tables.manifest(data, domain)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayUsage = function(data){
  var table = tables.usage(data)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayTraffic = function(data){
  var table = tables.traffic(data)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayCurrent = function(data){
  var table = tables.load(data)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayRevisionBasicInfo = function(revision, domain){
  space()
  trunc((revision.preview.underline).grey + (" (" + revision.publicFileCount + " files, " + revision.publicTotalSize + " size)").grey)
  trunc(("by " + revision.email).grey)
  space()
}

exports.displayRollforeInfo = function(response, domain){
  var table = tables.rollfore(response)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayRollbackInfo = function(response, domain){
  var table = tables.rollback(response)
  var rows  = table.toString().split("\n")
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayRevision = function(payload){
  space()
  log("   Promoted revision ".grey + payload.revision.rev + " to production.".grey)
  space()
}

exports.displayPreview = function(payload){
  //log(smart("preview:").grey + " " + payload.metadata.preview.underline)
  log("   live preview..............................................".grey + " " + payload.metadata.preview.grey.underline)
}

exports.displayCname = function(payload){
  if (payload.cname) log(smart("cname:").grey + " " + payload.cname.underline)
}

exports.displayRegions = function(payload, domain){
  var table = tableRegions(payload, domain)
  var rows  = table.toString().split("\n")
  //log(smart("CNAME:").grey + " dns.surge.sh " + "(or use NS servers below)".grey)
  //space()
  //log("   Preview at ".grey + "https://123456789.sintaxi.com".grey.underline)
  //log("   Origin regions…".grey)
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

var displayServers = exports.displayServers = function(instances){
  var table = tables.instances(instances)
  var rows  = table.toString().split("\n")
  //log(smart("CNAME:").grey + " dns.surge.sh " + "(or use NS servers below)".grey)
  //space()
  //log("   Preview at ".grey + "https://123456789.sintaxi.com".grey.underline)
  //log("   Origin regions…".grey)
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

exports.displayNameServers = function(instances, domain){
  var table = tables.instances(instances)
  var rows  = table.toString().split("\n")
  //log(smart("CNAME:").grey + " dns.surge.sh " + "(or use NS servers below)".grey)
  //space()
  //log("   Preview at ".grey + "https://123456789.sintaxi.com".grey.underline)
  //log("   Origin regions…".grey)
  space()
  rows.forEach(function(row, i){
    log(" ", row.grey)
  })
  space()
}

var displayConfirmations = exports.displayConfirmations = function(response){
  if (response.unconfirmed){
    
    if (response.confirmed && response.confirmed.length > 0){
      trunc("Confirmed:".grey)
      trunc("  " + response.confirmed.join(", ").green)
      space()
    }
    
    if (response.unconfirmed && response.unconfirmed.length > 0){
      trunc("Unconfirmed:".grey)
      trunc("  " + response.unconfirmed.join(", ").yellow)  
      space()
    }
    
  }
}

var displayConfig = exports.displayConfig = function(props, args){
  args = args || { short: false }

  var keys = Object.keys(props)
  if (keys.length == 0){
    //space()
    trunc(("Empty").grey)
  }else{
    //space()
    keys.forEach(function(k){
      var key   = k
      var value = props[k]
    
      if (props[k] === null){
        key   = shortsmart(key).grey
        value = "null".grey
      } else if (!isNaN(parseInt(value))){
        key   = shortsmart(key).grey
        value = value.toString().green
      } else {
        key   = shortsmart(key).grey
        // props travel as strings, but a stray boolean must not render
        // as `undefined` — colors only extends String.prototype
        value = String(value).green
      }

      if (props[k] !== null){
        log("   " + key + ": ".grey + value) 
      }else{
        if (!args.short) 
          log("   " + key + ": ".grey + value) 
      }
    })
    space()
  }
}


var displayCertInfo = exports.displayCertInfo = function(payload, args){
  if (payload.certs.length === 0){
    if (args.showEmpty) trunc("Empty".grey)
  }else{
    if (args.short === true){
      var table = tables.certsShort(payload.certs, args.colWidths || args.colWidth, args.platform)
      var rows = table.toString().split("\n")
      rows.forEach(function(row, i){
        log(" ", row.grey)
      })
    }else{
      payload.certs.forEach(function(cert, i){
        var table = tables.cert(cert)
        var rows = table.toString().split("\n")
        rows.forEach(function(row, i){
          log("  ", row.grey)
        })
      })
    }    
  }  
}

var displayMsgs = exports.displayMsgs = function(msgs, args){
  if (msgs){
    var table = tables.msgs(msgs, args.colWidth)
    var rows = table.toString().split("\n")
    rows.forEach(function(row, i){
      log(" ", row)
    })
  }
}

exports.displayPublishInfo = function(payload, platform){
  if (payload.config)
    displayConfig(payload.config, { short: true })

  // payload.msgsTop = [{ msg: "suggestion: run `surge encrypt sintaxi.com` to provision cert", color: "yellow", align: "left" }]
  // payload.msgsMid = [{ msg: "suggestion: run `surge encrypt sintaxi.com` to provision cert", color: "yellow" }]
  // payload.msgsBot = [{ msg: "suggestion: run `surge encrypt sintaxi.com` to provision cert", color: "yellow" }]

  // payload.dns carries the observed verdict (via) — the table header
  // reports what the domain's dns actually does; without it (old server)
  // the header falls back to the static nameserver advice
  var table      = tables.instances(payload.instances, payload.dns)
  var rows       = table.toString().split("\n")
  // the bottom border carries every column split of the body rows — the
  // cert box mirrors these widths so its cells align with the table
  var stripCodes = function(row){
    return row.replace(/[][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '')
  }
  var colWidths  = stripCodes(rows[rows.length - 1]).slice(1, -1).split("┴").map(function(seg){
    return seg.length
  })
  var tableCols  = rows[0].replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g, '').length

  // a terminal too slim for the full table (rows print two in) gets the
  // narrow layout instead. a log reports no width and keeps the full one
  var narrow = payload.dns && payload.dns.hasOwnProperty("via") && process.stdout.columns && tableCols + 2 > process.stdout.columns
    ? tables.narrowWidths(payload.certs, payload.dns, payload.instances, platform)
    : null
  if (narrow){
    rows       = tables.instances(payload.instances, payload.dns, narrow.fleet).toString().split("\n")
    colWidths  = narrow.verdicts
    tableCols  = stripCodes(rows[0]).length
  }
  
  if (payload.msgsTop)
    displayMsgs(payload.msgsTop, { short: true, showEmpty: false, colWidth: tableCols })

  // the verdicts box: CERT row(s) + DNS row together, above the fleet
  // table. old servers send no verdict — certs fall back to their own box
  // and the fleet table keeps its static nameserver header.
  if (payload.dns && payload.dns.hasOwnProperty("via")){
    tables.verdicts(payload.certs, payload.dns, colWidths, platform).toString().split("\n").forEach(function(row){
      log(" ", row.grey)
    })
  }else if (payload.certs){
    displayCertInfo(payload, { short: true, showEmpty: false, colWidth: tableCols, colWidths: colWidths, platform: platform })
  }

  if (payload.msgsMid)
    displayMsgs(payload.msgsMid, { short: true, showEmpty: false, colWidth: tableCols })
  
  //space()
  rows.forEach(function(row, i){ log(" ", row.grey) })
  //space()

  if (payload.msgsBot) 
    displayMsgs(payload.msgsBot, { short: true, showEmpty: false, colWidth: tableCols })
  
  var pad = function(str, len){
    if (str.length >= len) return str
    return pad("." + str, len)
  }

  var displayURL = function(u){
    var pre      = u.name + " "
    var pst      = u.domain
    var preCount = pre.length
    var pstCount = pst.length
    var numDots  = tableCols - pre.length - pst.length - 2
    var dots = pad(" ", numDots)
    log("   " + [pre, dots, pst.underline].join("").grey)
  }

  if (payload.urls) payload.urls.forEach(displayURL)
  space()
}




exports.displayInvites = function(payload){
  var table = tables.invites(payload.invites)
  var rows = table.toString().split("\n")
  rows.forEach(function(row, i){
    log(row.grey)
  })
  space()
}





var displayZoneFull = exports.displayZoneFull = function(payload){
  var table = tables.zone(payload)
  var rows = table.toString().split("\n")
  rows.forEach(function(row, i){ log("", row.grey); })
  space()
}

var displayZonePart = exports.displayZonePart = function(payload){
  var table = tables.customRecords(payload)
  var rows = table.toString().split("\n")
  rows.forEach(function(row, i){ log("", row.grey); })
  space()
}

exports.displayRecords = function(arg, type){
  reset()
  if (!arg.records || arg.records.length === 0){
    trunc("Empty".grey)
  }else{
    if (type === "dns"){
      return displayZonePart(arg)
    }else if(type === "zone"){
      return displayZoneFull(arg)
    }  
  }
}


// acme:docs.acme.com names the org a new domain is claimed for. returns
// { org, domain } for that shape, or null. A slug never has a dot, so a
// port (example.com:8080) or a scheme (https://...) is never read as one
exports.splitOrg = function(arg) {
  var m = /^([a-z0-9][a-z0-9-]*):([^\/].*)$/i.exec(String(arg || ""))
  if (!m || m[1].toLowerCase() === "http" || m[1].toLowerCase() === "https") return null
  if (!exports.validDomain(m[2])) return null
  return { org: m[1].toLowerCase(), domain: m[2] }
}

exports.validDomain = function(domain) {
  // *.acme.com is the zone's wildcard: one project for every name under
  // acme.com that has none of its own. One * only, leading, on a real zone
  if (typeof domain === "string" && domain.indexOf("*.") === 0) {
    var zone = domain.slice(2)
    return zone.indexOf("*") === -1 && isDomain(zone) === true
  }
  if (domain && (isDomain(domain) === true || isDomain(urlAddy(domain).host) === true)) {
    return true
  } else {
    return false
  }
}

exports.parseDomainsEmails = function(args){
  var domains = []
  var emails = []

  args.forEach(function(item){
    if (item.indexOf("@") !== -1){
      emails.push(item)
    } else {
      if (item.split(".").length > 1){
        domains.push(item)
      }
    }
  })

  return {
    domains: domains,
    emails: emails
  }
}

exports.defaults = {
  
  403: function(e, r, b){
    space()
    trunc("Unauthorized".yellow + " - Insufficient permission to access domain.".grey)
    space()
    process.exit(1)
  },

  404: function(e, r, b){
    space()
    trunc("Error".red + " - Not Found".grey)
    space()
    process.exit(1)
  }

}