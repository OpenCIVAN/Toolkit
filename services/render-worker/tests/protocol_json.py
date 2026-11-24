# SPDX-License-Identifier: BSD-3-Clause
"""JSON form of a message, as in `packages/protocol/fixtures/v1`.

u64 values are "0x..." strings and byte strings are lower-case hex under a `...Hex` key. This
mirrors `packages/protocol/src/fixture-json.ts`; the contract tests compare messages through this
camelCase JSON so a mistake in either language shows up as a plain dict difference.
"""

from __future__ import annotations

from typing import Any

from render_worker.protocol.messages import (
    Control,
    DepthInfo,
    Fov,
    Frame,
    FrameFlags,
    Header,
    Layer,
    Message,
    Pong,
    PoseUp,
    PoseUpFlags,
    Viewport,
)


def hex64(value: int) -> str:
    return f"0x{value:016x}"


def message_to_json(m: Message) -> dict[str, Any]:
    out: dict[str, Any] = {
        "type": m.type,
        "header": {"seq": m.header.seq, "tSendMs": m.header.t_send_ms},
    }
    body = m.body
    if isinstance(body, PoseUp):
        out["body"] = {
            "headPosSession": list(body.head_pos_session),
            "headQuatSession": list(body.head_quat_session),
            "predictedHeadPosSession": list(body.predicted_head_pos_session),
            "predictedHeadQuatSession": list(body.predicted_head_quat_session),
            "predictionDtMs": body.prediction_dt_ms,
            "ipdMeters": body.ipd_meters,
            "fovRad": {
                "left": body.fov_rad.left,
                "right": body.fov_rad.right,
                "up": body.fov_rad.up,
                "down": body.fov_rad.down,
            },
            "viewportPx": {"width": body.viewport_px.width, "height": body.viewport_px.height},
            "specHash": hex64(body.spec_hash),
            "flags": {
                "peekActive": body.flags.peek_active,
                "requestKeyframe": body.flags.request_keyframe,
                "desktop": body.flags.desktop,
            },
            "peekTargetClusterId": body.peek_target_cluster_id,
        }
    elif isinstance(body, Frame):
        out["body"] = {
            "clusterId": body.cluster_id,
            "tier": body.tier,
            "flags": {
                "keyframe": body.flags.keyframe,
                "peekStream": body.flags.peek_stream,
                "mergePreview": body.flags.merge_preview,
            },
            "specHash": hex64(body.spec_hash),
            "docSeq": hex64(body.doc_seq),
            "camPosSession": list(body.cam_pos_session),
            "camQuatSession": list(body.cam_quat_session),
            "projColumnMajor": list(body.proj_column_major),
            "near": body.near,
            "far": body.far,
            "tPoseRecvMs": body.t_pose_recv_ms,
            "tRenderStartMs": body.t_render_start_ms,
            "tRenderEndMs": body.t_render_end_ms,
            "tEncodeEndMs": body.t_encode_end_ms,
            "depth": {
                "width": body.depth.width,
                "height": body.depth.height,
                "encoding": body.depth.encoding,
            },
            "layers": [
                {"atlasRect": list(layer.atlas_rect), "zNear": layer.z_near, "zFar": layer.z_far}
                for layer in body.layers
            ],
            "colorChunkHex": body.color_chunk.hex(),
            "depthChunkHex": body.depth_chunk.hex(),
        }
    elif isinstance(body, Control):
        fields = dict(body.fields)
        if "description" in fields:
            fields["descriptionHex"] = fields.pop("description").hex()
        out["body"] = {"op": body.op, **fields}
    elif isinstance(body, Pong):
        out["body"] = {"pingTSendMs": body.ping_t_send_ms, "tRecvMs": body.t_recv_ms}
    return out


def message_from_json(j: dict[str, Any]) -> Message:
    header = Header(j["header"]["seq"], j["header"]["tSendMs"])
    kind = j["type"]
    body = j.get("body")
    if kind == "PING":
        return Message(kind, header)
    assert body is not None
    if kind == "PONG":
        return Message(kind, header, Pong(body["pingTSendMs"], body["tRecvMs"]))
    if kind == "CONTROL":
        fields = {k: v for k, v in body.items() if k not in ("op", "descriptionHex")}
        if "descriptionHex" in body:
            fields["description"] = bytes.fromhex(body["descriptionHex"])
        return Message(kind, header, Control(body["op"], fields))
    if kind == "POSE_UP":
        return Message(
            kind,
            header,
            PoseUp(
                head_pos_session=tuple(body["headPosSession"]),
                head_quat_session=tuple(body["headQuatSession"]),
                predicted_head_pos_session=tuple(body["predictedHeadPosSession"]),
                predicted_head_quat_session=tuple(body["predictedHeadQuatSession"]),
                prediction_dt_ms=body["predictionDtMs"],
                ipd_meters=body["ipdMeters"],
                fov_rad=Fov(**body["fovRad"]),
                viewport_px=Viewport(**body["viewportPx"]),
                spec_hash=int(body["specHash"], 16),
                flags=PoseUpFlags(
                    peek_active=body["flags"]["peekActive"],
                    request_keyframe=body["flags"]["requestKeyframe"],
                    desktop=body["flags"]["desktop"],
                ),
                peek_target_cluster_id=body["peekTargetClusterId"],
            ),
        )
    assert kind == "FRAME"
    return Message(
        kind,
        header,
        Frame(
            cluster_id=body["clusterId"],
            tier=body["tier"],
            flags=FrameFlags(
                keyframe=body["flags"]["keyframe"],
                peek_stream=body["flags"]["peekStream"],
                merge_preview=body["flags"]["mergePreview"],
            ),
            spec_hash=int(body["specHash"], 16),
            doc_seq=int(body["docSeq"], 16),
            cam_pos_session=tuple(body["camPosSession"]),
            cam_quat_session=tuple(body["camQuatSession"]),
            proj_column_major=tuple(body["projColumnMajor"]),
            near=body["near"],
            far=body["far"],
            t_pose_recv_ms=body["tPoseRecvMs"],
            t_render_start_ms=body["tRenderStartMs"],
            t_render_end_ms=body["tRenderEndMs"],
            t_encode_end_ms=body["tEncodeEndMs"],
            depth=DepthInfo(**body["depth"]),
            layers=tuple(
                Layer(tuple(layer["atlasRect"]), layer["zNear"], layer["zFar"])
                for layer in body["layers"]
            ),
            color_chunk=bytes.fromhex(body["colorChunkHex"]),
            depth_chunk=bytes.fromhex(body["depthChunkHex"]),
        ),
    )
