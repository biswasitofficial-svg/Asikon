// Phosphor Icons 2.1.1, regular weight. SVG sources are bundled locally.
import alarm from "./phosphor/alarm.svg";
import arrow_clockwise from "./phosphor/arrow-clockwise.svg";
import arrow_counter_clockwise from "./phosphor/arrow-counter-clockwise.svg";
import arrow_left from "./phosphor/arrow-left.svg";
import bell from "./phosphor/bell.svg";
import book_open from "./phosphor/book-open.svg";
import calendar_check from "./phosphor/calendar-check.svg";
import calendar_dots from "./phosphor/calendar-dots.svg";
import caret_down from "./phosphor/caret-down.svg";
import chart_bar from "./phosphor/chart-bar.svg";
import chart_line from "./phosphor/chart-line.svg";
import chat_centered_text from "./phosphor/chat-centered-text.svg";
import chats_circle from "./phosphor/chats-circle.svg";
import check_circle from "./phosphor/check-circle.svg";
import clock_counter_clockwise from "./phosphor/clock-counter-clockwise.svg";
import copy from "./phosphor/copy.svg";
import corners_out from "./phosphor/corners-out.svg";
import database from "./phosphor/database.svg";
import dots_three_vertical from "./phosphor/dots-three-vertical.svg";
import download_simple from "./phosphor/download-simple.svg";
import file_text from "./phosphor/file-text.svg";
import flask from "./phosphor/flask.svg";
import gear_six from "./phosphor/gear-six.svg";
import graduation_cap from "./phosphor/graduation-cap.svg";
import house from "./phosphor/house.svg";
import info from "./phosphor/info.svg";
import lifebuoy from "./phosphor/lifebuoy.svg";
import list from "./phosphor/list.svg";
import list_checks from "./phosphor/list-checks.svg";
import magnifying_glass from "./phosphor/magnifying-glass.svg";
import microphone from "./phosphor/microphone.svg";
import microphone_slash from "./phosphor/microphone-slash.svg";
import note_pencil from "./phosphor/note-pencil.svg";
import notebook from "./phosphor/notebook.svg";
import paper_plane_tilt from "./phosphor/paper-plane-tilt.svg";
import pencil_line from "./phosphor/pencil-line.svg";
import pencil_simple from "./phosphor/pencil-simple.svg";
import phone from "./phosphor/phone.svg";
import phone_disconnect from "./phosphor/phone-disconnect.svg";
import play from "./phosphor/play.svg";
import play_circle from "./phosphor/play-circle.svg";
import plus from "./phosphor/plus.svg";
import question from "./phosphor/question.svg";
import shield_check from "./phosphor/shield-check.svg";
import sign_out from "./phosphor/sign-out.svg";
import speaker_high from "./phosphor/speaker-high.svg";
import squares_four from "./phosphor/squares-four.svg";
import thumbs_up from "./phosphor/thumbs-up.svg";
import timer from "./phosphor/timer.svg";
import user_circle from "./phosphor/user-circle.svg";
import users from "./phosphor/users.svg";

import journal from "./phosphor/book-bookmark.svg";

import warning from "./phosphor/warning.svg";

import envelope from "./phosphor/envelope.svg";

const glyphs = {
  envelope,
  warning,
  journal,
  "alarm": alarm,
  "arrow-clockwise": arrow_clockwise,
  "arrow-counter-clockwise": arrow_counter_clockwise,
  "arrow-left": arrow_left,
  "bell": bell,
  "book-open": book_open,
  "calendar-check": calendar_check,
  "calendar-dots": calendar_dots,
  "caret-down": caret_down,
  "chart-bar": chart_bar,
  "chart-line": chart_line,
  "chat-centered-text": chat_centered_text,
  "chats-circle": chats_circle,
  "check-circle": check_circle,
  "clock-counter-clockwise": clock_counter_clockwise,
  "copy": copy,
  "corners-out": corners_out,
  "database": database,
  "dots-three-vertical": dots_three_vertical,
  "download-simple": download_simple,
  "file-text": file_text,
  "flask": flask,
  "gear-six": gear_six,
  "graduation-cap": graduation_cap,
  "house": house,
  "info": info,
  "lifebuoy": lifebuoy,
  "list": list,
  "list-checks": list_checks,
  "magnifying-glass": magnifying_glass,
  "microphone": microphone,
  "microphone-slash": microphone_slash,
  "note-pencil": note_pencil,
  "notebook": notebook,
  "paper-plane-tilt": paper_plane_tilt,
  "pencil-line": pencil_line,
  "pencil-simple": pencil_simple,
  "phone": phone,
  "phone-disconnect": phone_disconnect,
  "play": play,
  "play-circle": play_circle,
  "plus": plus,
  "question": question,
  "shield-check": shield_check,
  "sign-out": sign_out,
  "speaker-high": speaker_high,
  "squares-four": squares_four,
  "thumbs-up": thumbs_up,
  "timer": timer,
  "user-circle": user_circle,
  "users": users,
};

export function appIcon(name, classes) {
  const svg = glyphs[name] || glyphs.question;
  return svg.replace("<svg ", `<svg class="app-glyph ${classes}" data-glyph="${glyphs[name] ? name : "question"}" aria-hidden="true" focusable="false" `);
}
