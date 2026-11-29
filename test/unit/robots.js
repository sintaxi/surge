var should = require('should')
var fs = require('fs')
var os = require('os')
var path = require('path')

var root = path.join(__dirname, '..', '..')
var helpers = require(path.join(root, 'lib', 'util', 'helpers.js'))

// the edge answers Disallow for every <name>.surge.sh robots.txt, so a
// publish carrying one there says once that it isn't served
describe('robots.txt notice', function () {

  var tmp

  beforeEach(function () {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'surge-robots-'))
  })

  afterEach(function () {
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  var req = function (domain, extra) {
    return Object.assign({ project: tmp, domain: domain, configuration: { platform: "surge.sh" }, argv: {} }, extra || {})
  }

  it('speaks for a surge.sh subdomain whose project has robots.txt', function () {
    fs.writeFileSync(path.join(tmp, 'robots.txt'), 'User-agent: *\nAllow: /\n')
    helpers.robotsNotice(req('khaled.surge.sh')).should.eql('robots.txt is ignored on *.surge.sh - use a custom domain')
  })

  it('is quiet without a robots.txt', function () {
    should(helpers.robotsNotice(req('khaled.surge.sh'))).eql(null)
  })

  it('is quiet on a custom domain', function () {
    fs.writeFileSync(path.join(tmp, 'robots.txt'), 'User-agent: *\n')
    should(helpers.robotsNotice(req('example.com'))).eql(null)
    should(helpers.robotsNotice(req('notsurge.sh'))).eql(null)
  })

  it('is quiet for a preview', function () {
    fs.writeFileSync(path.join(tmp, 'robots.txt'), 'User-agent: *\n')
    should(helpers.robotsNotice(req('khaled.surge.sh', { argv: { stage: true } }))).eql(null)
  })

  it('follows the configured platform', function () {
    fs.writeFileSync(path.join(tmp, 'robots.txt'), 'User-agent: *\n')
    helpers.robotsNotice(req('foo.example.dev', { configuration: { platform: 'example.dev' } })).should.match(/\*\.example\.dev/)
    should(helpers.robotsNotice(req('foo.surge.sh', { configuration: { platform: 'example.dev' } }))).eql(null)
  })
})
