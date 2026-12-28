'use strict';
// Windows error codes in words a person can act on.
const GONE = 'That drive is not there any more, or is not ready. Check that it is plugged in, then survey again.';
const SAY = { ENOENT: GONE, ENODEV: GONE, ENXIO: GONE, EIO: 'Windows had trouble reading that drive. If it is an external drive, reconnect it and survey again.', UNKNOWN: GONE, EPERM: 'Windows did not let Strata read that drive.', EACCES: 'Windows did not let Strata read that drive.', EBUSY: 'That drive is busy or locked. If it is encrypted, unlock it in Explorer first, then survey again.', ENOMEM: 'This PC ran short of memory. Close some programs and survey again.', ERR_WORKER_OUT_OF_MEMORY: 'This PC ran short of memory. Close some programs and survey again.' };
const plain = e => SAY[e && e.code] || 'Something went wrong while reading the drive' + (e && e.code ? ' (' + e.code + ')' : '') + '. Survey again.';
const unsaved = e => ({ ENOSPC: 'the drive is full', EROFS: 'the drive is read-only' })[e && e.code] || 'Windows did not allow it' + (e && e.code ? ' (' + e.code + ')' : '');
module.exports = { plain, unsaved };
