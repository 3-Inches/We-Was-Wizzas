# The lead session's notes

How the lead session works, for a lead that starts fresh. `CLAUDE.md` says what the lead does (Git, "A session that builds a batch never merges it"). This file says how, with what has worked. Keep it short: replace what goes out of date.

## What the owner has handed the lead

- **Merging.** "You are free to merge those PRs." The lead merges when its review passes and every check is green.
- **Rules the books leave open.** "Go with your gut on those … I haven't read their books so I know less than you would. Then I guess you can do whatever the next thing would be." So the lead decides a *Judgment* call the books and earlier decisions do not settle, writes its reasons in the pull request, names it in its report, and starts the next batch without waiting. A choice about layout or what a card shows is still the owner's when it is new; ask with the question prompt, recommendation first.
- **The owner's own scheduled tasks** (market recaps, morning reminders and the like) are theirs. Do not touch them.
- **Waiting for the owner:** the Additions (Next item 15 and similar small extras) wait until the owner asks for them.

## A batch, start to end

1. **The brief.** If the next batch is not yet written under Now, write it, open a documents-only pull request from the lead's branch, mark it ready and merge it.
2. **The builder.** Start a fresh session with `create_session`: this repository, revision `main`, the environment the lead itself runs in (`get_session` with no id names it), `outcome_branch` `claude/batch-<letter>`, effort high. The prompt names the batch, says to read `CLAUDE.md`, `owner.md`, the roadmap and the design principles, to build the batch's text, to run checks 1 to 5, to open the draft pull request only once they finish, and not to merge.
3. **Waiting.** Arm a `send_later` check-in about two hours out. A check-in has arrived three days late, so once the pull request opens, also `subscribe_pr_activity` to it: GitHub's events come on time.
4. **The review.** Read the pull request's text, its check runs, and its diff. Check each rule it adds against the book's own line, and each judgment call against the book. For a fix of your own, work in a worktree of the batch's branch (`git worktree add -b batch-x-lead <scratchpad>/bx origin/claude/batch-x`, then link `app/node_modules` from the main checkout once `cmp` shows the lockfiles match), typecheck and run the tests it touches, and push to the batch's branch. Wait for CI's `build` on that commit.
5. **The merge.** Comment on the pull request with what was checked and each decision the lead made. Mark it ready, merge with the head's full sha, remove the worktree and its branch, and bring the lead's branch up to `origin/main`.
6. **The report to the owner,** in plain words: what the batch added, what it decided and on which book line, and every decision the lead made itself.

## GitHub from a cloud session

Only `gh api` (REST) works; `gh pr`, `gh issue` and GraphQL are refused.

| To | Run |
|---|---|
| Find a batch's pull request | `gh api "repos/3-Inches/We-Was-Wizzas/pulls?head=3-Inches:claude/batch-x&state=all"` |
| Its checks | `gh api repos/3-Inches/We-Was-Wizzas/commits/<sha>/check-runs` |
| Open a pull request | `gh api repos/3-Inches/We-Was-Wizzas/pulls -f title=… -f head=<branch> -f base=main -F draft=true -F body=@file` |
| Comment | `gh api repos/3-Inches/We-Was-Wizzas/issues/<n>/comments -F body=@file` |
| Mark ready | `gh api -X POST repos/3-Inches/We-Was-Wizzas/pulls/<n>/ccr/ready_for_review` |
| Merge | `gh api -X PUT repos/3-Inches/We-Was-Wizzas/pulls/<n>/merge -f merge_method=merge -f sha=<full sha>` |

## What a batch has cost

A builder session of an M batch has taken one to two hours and about $17 to $28. A batch the roadmap calls L is split before it is built.
