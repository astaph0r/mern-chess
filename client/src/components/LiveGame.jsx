import PropTypes from "prop-types";
import { Chessboard } from "react-chessboard";
import { Chess } from "chess.js";
import { useState, useMemo, useCallback, useEffect } from "react";
import socket from "./socket-client";
import useHashLocation from "../hooks/useHashLocation";
import { useAuthContext } from "../hooks/useAuthContext";
import { useRoute } from "wouter";
import white from "../assets/white.png";
import black from "../assets/black.png";

import {
	Statistic,
	Card,
	Tag,
	// Grid,
	Col,
	Row,
	List,
	Space,
	Button,
	Typography,
	Result,
	Alert,
	notification,
	theme,
	Spin,
} from "antd";

import {
	// DeleteOutlined,
	// ArrowUpOutlined,
	// ArrowDownOutlined,
	ShareAltOutlined,
	EyeOutlined,
} from "@ant-design/icons";

const boardWrapper = {
	width: "83vw",
	maxWidth: "70vh",
	margin: "1rem auto",
};

function LiveGame({
	room,
	players,
	viewers,
	orientation,
	// firstPlayer,
	handleRoomChange,
	handleOrientationChange,
	handlePlayersChange,
	handleViewersChange,
	// handleFirstPlayerChange,
	handleCleanup,
}) {
	const game = useMemo(() => new Chess(), []);
	const [fen, setFen] = useState(game.fen());
	const [over, setOver] = useState("");
	const [message, setMessage] = useState("--");
	const [timer, setTimer] = useState(10);
	const [moveFrom, setMoveFrom] = useState(null);
	const [moveTo, setMoveTo] = useState(null);
	const [timeoutId, setTimeoutId] = useState(null);
	const [showPromotionDialog, setShowPromotionDialog] = useState(false);
	// eslint-disable-next-line no-unused-vars
	const [moveSquares, setMoveSquares] = useState({});
	const [optionSquares, setOptionSquares] = useState({});
	const { token } = theme.useToken();
	const turn = fen.split(" ")[1] === "w" ? "w" : "b";
	const [api, contextHolder] = notification.useNotification();
	const playerColor = orientation === "white" ? "w" : orientation === "black" ? "b" : null;
	const outcomeType = useMemo(() => {
		if (!over) return "info";
		const text = over.toLowerCase();
		if (
			text.includes("draw") ||
			text.includes("stalemate") ||
			text.includes("tie")
		) {
			return "warning";
		}
		if (text.includes("won") || text.includes("win")) {
			return "success";
		}
		if (text.includes("lost") || text.includes("lose")) {
			return "error";
		}
		return "warning";
	}, [over]);

	const [playMatch, playParams] = useRoute("/live/play/:gameId");
	const [viewMatch, viewParams] = useRoute("/live/view/:gameId");
	const gameId = playMatch
		? playParams.gameId
		: viewMatch
		? viewParams.gameId
		: null;
	const { user } = useAuthContext();

	const [, hashNavigate] = useHashLocation();
	const isMyTurn =
		!viewMatch &&
		room &&
		players.length === 2 &&
		orientation &&
		turn === orientation[0];
	const showTurnSpinner = !isMyTurn && room && players.length === 2 && !over;
	const origin = window.location.origin;
	const playUrl = useMemo(() => {
		return gameId ? `${origin}/#/live/play/${gameId}` : window.location.href;
	}, [origin, gameId]);
	const viewUrl = useMemo(() => {
		return gameId ? `${origin}/#/live/view/${gameId}` : window.location.href;
	}, [origin, gameId]);

	const copyToClipboard = async (text, label) => {
		try {
			await navigator.clipboard.writeText(text);
			api.info({
				message: "Copied to clipboard",
				description: label,
				placement: "topRight",
			});
		} catch (error) {
			api.error({
				message: "Copy failed",
				description: "Please try again.",
				placement: "topRight",
			});
		}
	};

	const handleExit = () => {
		socket.emit("closeRoom", {
			roomId: room,
		});
		handleCleanup();
		hashNavigate("/");
	};

	const GetTimeLeft = (timeout) => {
		return Math.ceil(
			(timeout._idleStart + timeout._idleTimeout - Date.now()) / 1000
		);
	};

	const FinishGame = () => {
		console.log("Game ended");
	};
	// const InterruptTimeout = () => {
	// 	setTimer(0);
	// 	setMessage('');
	// }

	// useEffect(() => {
	// 	console.log(`room: ${room}, players ${players}, fen: ${fen}`);
	// }, [fen, room, players]);
	// useEffect(() => {
	// 	console.log("Something changed room state");
	// 	console.log(`room: ${room}`);
	// }, [room]);

	useEffect(
		() => {
			// console.log(match, params);

			// console.log(firstPlayer);
			if (playMatch) {
				// console.log("check", room);
				if (!room && !over) {
					socket.emit(
						"joinPlayRoom",
						{
							roomId: gameId,
							username: user ? user.username : null,
						},
						(r) => {
							if (r.error) {
								setOver(r.message);
								return console.log(r.message);
							}
							// console.log("response:", r);
							handleRoomChange(r.roomData.roomId);
							handlePlayersChange(r.roomData.players);
							handleViewersChange(r.roomData.viewers);
							handleOrientationChange(
								r.roomData.players.filter(
									(e) =>
										e.id === socket.id ||
										(user && e.username === user.username)
								)[0].orientation
							);
						}
					);
				}
			}
			if (viewMatch && !room && !over) {
				// if (!room) {
				socket.emit(
					"joinViewRoom",
					{
						roomId: gameId,
						username: user ? user.username : null,
					},
					(r) => {
						if (r.error) {
							setOver(r.message);
							return console.log(r.message);
						}
						// console.log("response:", r);
						if (r.roomData.fen) {
							game.load(r.roomData.fen);
							setFen(game.fen());
							// makeAMove(r.lastMove)
						}
						handleRoomChange(r.roomData.roomId);
						handlePlayersChange(r.roomData.players);
						handleViewersChange(r.roomData.viewers);
					}
				);
				// }
			}
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[]
	);

	useEffect(() => {
		socket.on("playerJoined", ({ roomData }) => {
			handlePlayersChange(roomData.players);
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		socket.on("viewerJoined", ({ viewers }) => {
			handleViewersChange(viewers);
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// useEffect(() => {
	// 	socket.on("playerDisconnected", ({ player }) => {
	// 		console.log("playerDisconnected");
	// 		setOver(
	// 			`${
	// 				player.username ? player.username : player.id
	// 			} has disconnected.`
	// 		);
	// 		// handleCleanup();
	// 	});
	// 	// eslint-disable-next-line react-hooks/exhaustive-deps
	// }, []);

	useEffect(() => {
		socket.on("playerQuit", () => {
			console.log("playerQuit");
			setOver("You won. Opponent quit.");
			// handleCleanup();
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		socket.on("viewerLeft", ({ viewers }) => {
			handleViewersChange(viewers);
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		if (timeoutId && timer>0) {
			setTimer(GetTimeLeft(timeoutId));
			setMessage(`Waiting for reconnection. [${timer} seconds]`);
		}
	}, [timeoutId, timer]);

	useEffect(() => {
		socket.on("playerDisconnected", ({ players }) => {
			handlePlayersChange(players);

			//need to update timer every second instead of just setting initially
			const timeout = setTimeout(FinishGame, 10000);
			setTimeoutId(timeout);

			//need to set a countdown and also to break countdown if user rejoins
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		socket.on("playerRejoined", ({ players }) => {
			handlePlayersChange(players);
			clearTimeout(timeoutId);
			setTimeoutId(null);
			setTimer(0);
			setMessage("--");

			//need to set a countdown and also to break countdown if user rejoins
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		if (playMatch) {
			if (room) {
				socket.emit("updateFen", {
					// move,
					roomId: room,
					fen,

					//got some error at this on the socket server side that roomId is undefined, should happen though, happended when opponent disonnected
				});
			}
		}
	}, [fen, playMatch, room]);

	const getMoveOptions = (square) => {
		try {
			const moves = game.moves({
				square,
				verbose: true,
			});
			if (moves.length === 0) {
				setOptionSquares({});
				return false;
			}

			const newSquares = {};
			moves.map((move) => {
				newSquares[move.to] = {
					background:
						game.get(move.to) &&
						game.get(move.to).color !== game.get(square).color
							? "radial-gradient(circle, rgba(0,0,0,.1) 85%, transparent 85%)"
							: "radial-gradient(circle, rgba(0,0,0,.1) 25%, transparent 25%)",
					borderRadius: "50%",
				};
				return move;
			});
			newSquares[square] = {
				background: "rgba(255, 255, 0, 0.4)",
			};
			setOptionSquares(newSquares);
			return true;
		} catch (error) {
			console.log(error);
		}
	};

	const makeAMove = useCallback(
		(move) => {
			try {
				const result = game.move(move);
				setFen(game.fen());

				// console.log(
				// 	"over, checkmate",
				// 	game.isGameOver(),
				// 	game.isCheckmate()
				// );

				if (game.isGameOver()) {
					if (game.isCheckmate()) {
						const winnerColor = game.turn() === "w" ? "b" : "w";
						const winnerLabel = winnerColor === "w" ? "White" : "Black";
						if (viewMatch || !playerColor) {
							setOver(`Checkmate. ${winnerLabel} wins.`);
						} else {
							setOver(
								winnerColor === playerColor
									? "You won by checkmate."
									: "You lost by checkmate."
							);
						}
					} else if (game.isDraw()) {
						setOver("Draw.");
					} else {
						setOver("Game over.");
					}
				}

				return result;
			} catch (e) {
				return null;
			}
		},
		[game]
	);

	useEffect(() => {
		// if (viewMatch && fen === new Chess().fen()) {
		// 	socket.on("move", ({ fen }) => {
		// 		setFen(fen);
		// 	});
		// }
		socket.on("move", ({ move }) => {
			makeAMove(move);
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [makeAMove]);

	const onSquareClick = (square) => {
		try {
			if (viewMatch) return false;
			if (game.turn() !== orientation[0]) return false;

			if (players.length < 2) return false;

			if (!moveFrom) {
				const hasMoveOptions = getMoveOptions(square);
				if (hasMoveOptions) setMoveFrom(square);
				return;
			} else {
				const moves = game.moves({
					moveFrom,
					verbose: true,
				});
				const foundMove = moves.find(
					(m) => m.from === moveFrom && m.to === square
				);

				if (!foundMove) {
					const hasMoveOptions = getMoveOptions(square);
					setMoveFrom(hasMoveOptions ? square : null);
					return;
				}

				setMoveTo(() => square);
				if (
					(foundMove.color === "w" &&
						foundMove.piece === "p" &&
						square[1] === "8") ||
					(foundMove.color === "b" &&
						foundMove.piece === "p" &&
						square[1] === "1")
				) {
					setShowPromotionDialog(true);
					return;
				}

				const moveData = {
					from: moveFrom,
					to: square,
					color: game.turn(),
					promotion: "q",
				};
				const move = makeAMove(moveData);

				if (move === null) {
					const hasMoveOptions = getMoveOptions(square);
					if (hasMoveOptions) setMoveFrom(square);
					return;
				}

				socket.emit("move", {
					move,
					room,
					// fen,
				});

				setMoveFrom(null);
				setMoveTo(null);
				setOptionSquares({});
				return;
			}
		} catch (error) {
			console.log(error);
		}
	};

	function onPromotionPieceSelect(piece) {
		try {
			if (piece) {
				const moveData = {
					from: moveFrom,
					to: moveTo,
					color: game.turn(),
					promotion: piece[1].toLowerCase() ?? "q",
				};
				makeAMove(moveData);
			}

			setMoveFrom(null);
			setMoveTo(null);
			setShowPromotionDialog(false);
			setOptionSquares({});
			return true;
		} catch (error) {
			console.log(error);
		}
	}

	return (
		<Row gutter={[16, 16]}>
			{contextHolder}
			<Col
				xs={{
					span: 24,
					offset: 0,
					// order: 2,
				}}
				md={{
					span: 24,
					offset: 0,
				}}
				xl={{
					span: 6,
					offset: 0,
					order: 3,
				}}
			>
				<Card bordered={false}>
					<Space direction="vertical" size="middle" style={{ width: "100%" }}>
						<Space
							align="center"
							style={{ width: "100%", justifyContent: "space-between" }}
						>
							<Typography.Title level={4} style={{ margin: 0 }}>
								Multiplayer
							</Typography.Title>
							<Space size="small">
								{user && <Tag color="blue">@{user.username}</Tag>}
								{viewMatch && <Tag color="orange">View Mode</Tag>}
							</Space>
						</Space>
						<Row gutter={[12, 12]}>
							<Col span={12}>
								<Statistic
									title="Status"
									value={
										over
											? "Game Over"
											: players.length === 2
												? game.inCheck()
													? "Check"
													: "Active"
												: "Waiting"
									}
									valueStyle={{
										color: over
											? "#cf1322"
											: players.length !== 2 || game.inCheck()
												? token.colorWarningText
												: "#3f8600",
									}}
								/>
							</Col>
							<Col span={12}>
								<Statistic
									title="To Move"
									value={turn === "w" ? "White" : "Black"}
									valueStyle={{ color: token.colorPrimaryText }}
									prefix={
										turn === "w" ? (
											<img src={white} height={20} />
										) : (
											<img src={black} height={20} />
										)
									}
								/>
							</Col>
							{message !== "--" && (
								<Col span={24}>
									<Typography.Text type="secondary">
										{message}
									</Typography.Text>
								</Col>
							)}
						</Row>
						<Space direction="vertical" size="small" style={{ width: "100%" }}>
							<Button
								block
								size="large"
								onClick={() => copyToClipboard(playUrl, "Game link copied")}
							>
								<ShareAltOutlined />
								Game Link
							</Button>
							<Button
								block
								size="large"
								onClick={() => copyToClipboard(viewUrl, "View link copied")}
							>
								<EyeOutlined />
								View Link
							</Button>
						</Space>
						<Button
							block
							type="primary"
							onClick={handleExit}
						>
							{playMatch && !over ? "Quit" : "Exit"}
						</Button>
					</Space>
				</Card>
			</Col>
			<Col
				xs={{
					span: 24,
					offset: 0,
					// order: 1,
				}}
				md={{
					span: 24,
					offset: 0,
				}}
				xl={{
					span: 12,
					offset: 0,
					order: 2,
				}}
			>
				<>
					<div style={{ ...boardWrapper, display: "flex", flexDirection: "column", gap: 12 }}>
						<div
							style={{
								display: "flex",
								justifyContent: "center",
								alignItems: "center",
								height: showTurnSpinner ? 36 : 0,
								opacity: showTurnSpinner ? 1 : 0,
								transform: showTurnSpinner ? "translateY(0)" : "translateY(-8px)",
								transition: "opacity 180ms ease, transform 220ms ease, height 220ms ease",
							}}
						>
							<Spin />
						</div>
						{over && (
							<Alert
								// banner
								showIcon
								type={outcomeType}
								message={over}
								style={{ textAlign: "center" }}
							/>
						)}
						{room ? (
							<div
								style={{
									transform: showTurnSpinner
										? "translateY(6px)"
										: "translateY(0)",
									transition: showTurnSpinner
										? "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1.2)"
										: "transform 180ms ease",
								}}
							>
								<Chessboard
									id="ClickToMove"
									animationDuration={200}
									boardOrientation={orientation}
									arePiecesDraggable={false}
									position={fen}
									onSquareClick={onSquareClick}
									onPromotionPieceSelect={onPromotionPieceSelect}
									customBoardStyle={{
										borderRadius: "4px",
										boxShadow: "0 2px 10px rgba(0, 0, 0, 0.5)",
									}}
									customSquareStyles={{
										...moveSquares,
										...optionSquares,
									}}
									promotionToSquare={moveTo}
									showPromotionDialog={showPromotionDialog}
								/>
							</div>
						) : (
							<Result
								status="403"
								title="403"
								subTitle="Sorry, you are not authorized to access this page."
							/>
						)}
					</div>
				</>
			</Col>
			<Col
				xs={{
					span: 24,
					offset: 0,
					// order: 3,
				}}
				md={{
					span: 24,
					offset: 0,
				}}
				xl={{
					span: 6,
					offset: 0,
					order: 1,
				}}
			>
				{/* <Card bordered={false}> */}
				<Row gutter={[16, 16]}>
					<Col
						xs={{
							span: 24,
							offset: 0,
						}}
						md={{
							span: 12,
							offset: 0,
						}}
						xl={{
							span: 24,
							offset: 0,
						}}
					>
						<List
							header={
								<Typography.Title
									style={{ marginTop: 12 }}
									level={5}
								>
									Players
								</Typography.Title>
							}
							bordered
							dataSource={players}
							renderItem={(player) => (
								<List.Item>
									<Typography.Text>
										{player.online ? "🟢 " : "🔴 "}
										{player.username
											? player.username
											: player.id}
									</Typography.Text>
								</List.Item>
							)}
						/>
					</Col>
					<Col
						xs={{
							span: 24,
							offset: 0,
						}}
						md={{
							span: 12,
							offset: 0,
						}}
						xl={{
							span: 24,
							offset: 0,
						}}
					>
						<List
							header={
								<Typography.Title
									style={{ marginTop: 12 }}
									level={5}
								>
									Viewers
								</Typography.Title>
							}
							pagination={{
								pageSize: 4,
								size: "small",
							}}
							bordered
							dataSource={viewers}
							renderItem={(viewer) => (
								<List.Item>
									<Typography.Text>
										{viewer.username
											? viewer.username
											: viewer.id}
									</Typography.Text>
								</List.Item>
							)}
						/>
					</Col>
				</Row>
			</Col>
		</Row>
	);
}

LiveGame.propTypes = {
	room: PropTypes.string,
	players: PropTypes.array,
	viewers: PropTypes.array,
	orientation: PropTypes.string,
	firstPlayer: PropTypes.bool,
	handleRoomChange: PropTypes.func,
	handlePlayersChange: PropTypes.func,
	handleOrientationChange: PropTypes.func,
	handleViewersChange: PropTypes.func,
	handleCleanup: PropTypes.func,
};

export default LiveGame;
