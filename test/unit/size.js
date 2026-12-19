var should = require('should')
var fs = require('fs')
var os = require('os')
var path = require('path')

var root = path.join(__dirname, '..', '..')
var helpers = require(path.join(root, 'lib', 'util', 'helpers.js'))
var size = require(path.join(root, 'lib', 'middleware', '_shared', '_size.js'))

// the size line and the file-count/project-size headers count what
// surge-stream packs: symlinks as the content they point at, links that
// resolve to nothing left out
describe('project size', function () {

  var tmp, proj, realLog

  var run = function () {
    var req = { project: proj }
    size(req, function () {})
    return req
  }

  beforeEach(function () {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'surge-size-'))
    proj = path.join(tmp, 'proj')
    fs.mkdirSync(proj)
    fs.writeFileSync(path.join(proj, 'index.html'), 'hello')
    realLog = helpers.log
    helpers.log = function () {}
  })

  afterEach(function () {
    helpers.log = realLog
    fs.rmSync(tmp, { recursive: true, force: true })
  })

  it('counts a symlinked file at the size of its target', function () {
    fs.writeFileSync(path.join(tmp, 'data.json'), '0123456789')
    fs.symlinkSync(path.join(tmp, 'data.json'), path.join(proj, 'data.json'))
    var req = run()
    req.fileCount.should.equal(2)
    req.projectSize.should.equal(15)
  })

  it('counts the files inside a symlinked directory', function () {
    fs.mkdirSync(path.join(tmp, 'assets'))
    fs.writeFileSync(path.join(tmp, 'assets', 'a.css'), 'abc')
    fs.writeFileSync(path.join(tmp, 'assets', 'b.js'), 'abcd')
    fs.symlinkSync(path.join(tmp, 'assets'), path.join(proj, 'assets'))
    var req = run()
    req.fileCount.should.equal(3)
    req.projectSize.should.equal(12)
  })

  it('leaves out a dangling link and a link back to an ancestor', function () {
    fs.symlinkSync(path.join(tmp, 'nowhere'), path.join(proj, 'dangling'))
    fs.symlinkSync(proj, path.join(proj, 'loop'))
    var req = run()
    req.fileCount.should.equal(1)
    req.projectSize.should.equal(5)
  })

  it('still applies the ignore rules', function () {
    fs.mkdirSync(path.join(tmp, 'deps'))
    fs.writeFileSync(path.join(tmp, 'deps', 'x.js'), 'abc')
    fs.symlinkSync(path.join(tmp, 'deps'), path.join(proj, 'node_modules'))
    fs.writeFileSync(path.join(proj, '.surgeignore'), 'skip.txt\n')
    fs.writeFileSync(path.join(proj, 'skip.txt'), 'abc')
    var req = run()
    req.fileCount.should.equal(1)
    req.projectSize.should.equal(5)
  })

})
