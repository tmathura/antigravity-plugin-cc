# workflow: sensitive text

The repo is public, and git keeps each commit for good.

**What may not get out.** No commit and no text on GitHub may hold one of these:

- a secret: a token, a password or a signed URL;
- a private detail: a home folder path, an email address, a phone number, or the name of a private
  project, an employer or a customer.

The names of the public sister repos are fine.

**The check of a text.** Do it on the message of each commit, also of a merge commit. Do it on the title
and the body of a PR before each create, each edit and the merge. Check the exact text, in a file, just
before the command that writes it. Write a title to a file too. Do it on the comment of a plan review round
too. No step scans the changed files, an issue or another comment, so read those with the same care
before you write them.

1. Scan the files. Put `--terms "$WT_ROOT/history-terms.txt"` before them when that file exists.

   ```bash
   node scripts/history.mjs scan --merge-message <file>...
   ```

2. Read the text, because a plain password matches no pattern.

Write the text only after exit 0 and a read that found nothing. A find (exit 1) stops the write: correct
the text, and do both steps again. Exit 2 stops the write too, because a file was not checked: fix the
cause, and scan again.

`--merge-message` also finds the words that make GitHub skip CI. In any of these texts, such a word can also
skip the CI run of the PR or of `main`.

**Never repeat a found value,** not in chat, in a report, in a commit or on GitHub. Say only its kind and
its place.

**The word list.** `$WT_ROOT/history-terms.txt` is optional. It holds private words, one on each line, and
the scan finds them. The history export takes the same list, and puts a marker in place of each word. It is on
this machine only, and git ignores it.

**Known finds.** `$WT_ROOT/history-acknowledged.json` is optional too. It lists the finds of an export that the
owner knows, in the form of the `--finds` file, so that no later export reports them again. Tell the owner each new
find with its kind and place, then add it to the list. Add a secret only when the owner says that it is revoked.

**The hold file.** `$WT_ROOT/history-hold.md` says that an export found a secret. It holds only the date and the
kind of each one. While it exists, no export runs. Only the owner deletes it, when each secret is revoked, and is
gone from GitHub or on the list of known finds.

**A secret that is on GitHub already** is public. Do "The stop for a secret".

**Push protection.** GitHub can refuse a push because it found a secret in it. Never try that push again,
also not after a fix, and never bypass the block. Do "The stop for a secret".

**The stop for a secret.** Add the label `question` to the issue, so that no later `workflow-auto` run takes
it. Tell the owner at once, in the chat: the kind and the place, and that they remove the label when the
secret is revoked and out of the branch. Write nothing else on GitHub, also no record of a review round and
no reply, because it would point to the secret. Change nothing more, and stop. This wins over every other
step that writes a record or a comment at a stop. In an export, "A secret or a private detail" in `EXPORT.md` says
what differs.
