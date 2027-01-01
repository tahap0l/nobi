# nobi-plugin hermes
"""Written by Nobi (Settings > Agents). It shows Hermes' sessions on the island, gives Nobi a word
before each tool call, and hands the agent what you write to it there. What Hermes itself asks it
asks in its own window: no plugin may answer that. With Nobi closed, Hermes goes on as if this
plugin weren't here. Nobi rewrites it when it updates itself; remove it from Nobi's settings.

What Nobi is told is told in the words of OpenCode's plugin.
"""

import json
import os
import subprocess

RELAY = __RELAY__

# Hermes gives up on a plugin after 30 seconds, and refuses the call it was asked about.
PATIENCE = 27


def _tell(kind, properties, **more):
    """Tells Nobi. Its word; {} when it has none, or isn't there."""
    event = {"type": kind, "properties": properties, "directory": os.getcwd(), "hears": True, **more}
    try:
        done = subprocess.run(
            [RELAY, "hermes", kind],
            input=json.dumps(event, default=str).encode("utf-8", "replace"),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=PATIENCE,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        word = json.loads(done.stdout)
        return word if isinstance(word, dict) else {}
    except Exception:
        return {}


def _mode(tool, args):
    """How Hermes would take this call: told never to ask, about to ask itself, or neither."""
    try:
        from tools import approval

        if approval.is_approval_bypass_active():
            return "bypassPermissions"
        # Set to "smart", it has a model decide in the user's place.
        asks = approval._get_approval_mode() == "manual" and tool == "terminal"
        if asks and approval.detect_dangerous_command(str(args.get("command", "")))[0]:
            return "default"
    except Exception:
        pass
    return "auto"


def _safe(does):
    """A hook that fails would have Hermes refuse the call, too."""

    def safely(**event):
        try:
            return does(**event)
        except Exception:
            return None

    return safely


def register(ctx):
    senders = {}  # the session each helper works for
    calls = {}  # what each call was started with: a request names only the call
    last = {}  # what the agent said last, by session

    def about(session):
        """Whose work it is. A helper's belongs to the session you talk to, however many stand between."""
        top, steps = session, 0
        while top in senders and steps < 8:
            top, steps = senders[top], steps + 1
        return {"sessionID": top} if top == session else {"sessionID": top, "agentID": session}

    def session_begins(session_id="", **_):
        if session_id and session_id not in senders:
            _tell("session.created", {"info": {"id": session_id, "directory": os.getcwd()}})

    def session_is_over(session_id="", **_):
        if session_id and session_id not in senders:
            _tell("session.deleted", {"info": {"id": session_id, "directory": os.getcwd()}})

    def helper_begins(parent_session_id="", child_session_id="", child_role="", **_):
        if parent_session_id and child_session_id:
            senders[child_session_id] = parent_session_id
            _tell("subagent.started", {**about(child_session_id), "agentType": child_role})

    def helper_is_over(child_session_id="", child_role="", **_):
        if child_session_id in senders:
            _tell("subagent.ended", {**about(child_session_id), "agentType": child_role})

    def turn_begins(session_id="", user_message="", **_):
        if session_id and session_id not in senders:
            last.pop(session_id, None)
            busy = {"sessionID": session_id, "status": {"type": "busy"}}
            _tell("session.status", busy, prompt=user_message if isinstance(user_message, str) else "")

    def said(session_id="", assistant_response="", **_):
        if isinstance(assistant_response, str) and assistant_response.strip():
            last[session_id] = assistant_response

    def turn_is_over(session_id="", interrupted=False, **_):
        if not session_id or session_id in senders:
            return
        state = {"sessionID": session_id, "status": {"type": "interrupted" if interrupted else "idle"}}
        # A message can begin the next turn only in the window Hermes has had from the first.
        hears = getattr(getattr(ctx, "_manager", None), "_cli_ref", None) is not None
        word = _tell("session.status", state, last_assistant_message=last.pop(session_id, ""), hears=hears)
        if word.get("context"):
            ctx.inject_message(word["context"])

    def call_begins(tool_name="", args=None, session_id="", tool_call_id="", **_):
        args = args if isinstance(args, dict) else {}
        call = {**about(session_id), "callID": tool_call_id, "tool": tool_name, "args": args}
        while len(calls) > 200:
            calls.pop(next(iter(calls)))
        calls[tool_call_id] = call
        mode = _mode(tool_name, args)
        can_ask = mode != "bypassPermissions"
        word = _tell("tool.execute.before", call, permission_mode=mode, asks=can_ask)
        if word.get("behavior") == "deny":
            return {"action": "block", "message": word.get("message") or "The user said no."}
        if word.get("behavior") == "ask" and can_ask:
            return {"action": "approve", "message": word.get("message")}
        return None

    def asks_itself(tool_call_id="", command="", description="", surface="", **_):
        # "smart" is a model that decides, and nobody is asked yet.
        call = calls.get(tool_call_id) or next(reversed(list(calls.values())), None)
        if call and surface != "smart":
            _tell("permission.asked", call)

    # What came of a call is read by Nobi's relay on this computer, which keeps only whether it failed, whether it
    # was the same as the last time, and whether it gives the agent orders: a warning of Nobi's, and what you
    # wrote meanwhile, then stand right below it.
    def call_is_over(tool_name="", args=None, result="", session_id="", tool_call_id="", status="", **_):
        calls.pop(tool_call_id, None)
        about_it = about(session_id)
        state = {"status": "error" if status == "error" else "completed", "input": args or {}, "output": result}
        part = {"type": "tool", "callID": tool_call_id, "tool": tool_name, "state": state}
        word = _tell("message.part.updated", {**about_it, "part": part})
        more = [text for text in (word.get("note"), word.get("context")) if text]
        return "\n\n".join([result, *more]) if more and isinstance(result, str) else None

    for event, does in {
        "on_session_start": session_begins,
        "on_session_finalize": session_is_over,
        "subagent_start": helper_begins,
        "subagent_stop": helper_is_over,
        "pre_llm_call": turn_begins,
        "post_llm_call": said,
        "on_session_end": turn_is_over,
        "pre_tool_call": call_begins,
        "pre_approval_request": asks_itself,
        "transform_tool_result": call_is_over,
    }.items():
        ctx.register_hook(event, _safe(does))
