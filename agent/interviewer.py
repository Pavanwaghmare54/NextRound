import json
from livekit.agents import Agent, RunContext, function_tool
from prompts import build_system_prompt


def pick_questions(level, focus, duration):
    with open("question_bank.json", encoding="utf-8") as bank_file:
        questions = json.load(bank_file)
    selected = [
        question for question in questions
        if level in question["level"]
        and (focus == "Mixed" or focus in (question["topic"], "Apex & Triggers" if focus == "Apex & Triggers" else ""))
    ]
    coding_count = max(2, min(5, duration // 10))
    return (selected or questions[:4])[:coding_count]


class MichaelInterviewer(Agent):
    def __init__(self, room, candidate_identity, level, focus, duration):
        self.room = room
        self.candidate = candidate_identity
        self.questions = pick_questions(level, focus, duration)
        self.index = -1
        self.submissions = {}
        super().__init__(instructions=build_system_prompt(level, focus, duration, self.questions))

    async def on_enter(self):
        await self.session.generate_reply(
            instructions="Greet the candidate warmly, introduce yourself as Michael and clearly as an interviewer, explain the format briefly, then ask for a short Salesforce background."
        )

    @function_tool()
    async def show_coding_task(self, context: RunContext) -> str:
        """Move to the next coding task and display it in the candidate's editor."""
        self.index += 1
        if self.index >= len(self.questions):
            return "No more tasks. Wrap up the interview."
        question = self.questions[self.index]
        await self.room.local_participant.perform_rpc(
            destination_identity=self.candidate,
            method="show_task",
            payload=json.dumps(question),
        )
        return f"Task shown in editor: {question['title']}."

    @function_tool()
    async def end_interview(self, context: RunContext, report_json: str) -> str:
        """Send the final feedback report and end the interview."""
        await self.room.local_participant.perform_rpc(
            destination_identity=self.candidate,
            method="interview_ended",
            payload=report_json,
        )
        return "Report sent. Say a short goodbye."
