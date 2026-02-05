import { Chessboard } from "react-chessboard";
import { Chess } from "chess.js";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { useRoute } from "wouter";
import useHashLocation from "../hooks/useHashLocation";

import PropTypes from "prop-types";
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
	Select,
	Spin,
	Typography,
	Alert,
	theme,
} from "antd";

import {
	DeleteOutlined,
} from "@ant-design/icons";
import { useAuthContext } from "../hooks/useAuthContext";

const boardWrapper = {
	width: "83vw",
	maxWidth: "75vh",
	margin: "1rem auto",
};
const START_FEN = new Chess().fen();

// const { useBreakpoint } = Grid;

const SingleGame = ({ mongoSavedGames, handleMongoSavesChange }) => {
	// const screens = useBreakpoint();

	const game = useMemo(() => new Chess(), []); // <- 1
	const [fen, setFen] = useState(game.fen());
	const [over, setOver] = useState("");
	const [engineThinking, setEngineThinking] = useState(false);
	const [engineDepth, setEngineDepth] = useState(12);
	const engineTimeoutRef = useRef(null);
	const engineBusyRef = useRef(false);
	const makeAMoveRef = useRef(null);
	const lastEngineFenRef = useRef(null);
	const engineMoveWorkerRef = useRef(null);
	const humanColor = "w";
	const engineColor = humanColor === "w" ? "b" : "w";
	const [moveFrom, setMoveFrom] = useState(null);
	const [moveTo, setMoveTo] = useState(null);
	const [showPromotionDialog, setShowPromotionDialog] = useState(false);
	const [moveSquares, setMoveSquares] = useState({});
	const [optionSquares, setOptionSquares] = useState({});
	const { user } = useAuthContext();
	const [, params] = useRoute("/single/:gameId");

	const [, hashNavigate] = useHashLocation();
	const [localSavedGames, setLocalSavedGames] = useState([]);
	// const [cloudSavedGames, setCloudSavedGames] = useState([]);
	const { token } = theme.useToken();
	const turn = fen.split(" ")[1] === "w" ? "w" : "b";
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

	const clearEngineTimeout = () => {
		if (engineTimeoutRef.current) {
			clearTimeout(engineTimeoutRef.current);
			engineTimeoutRef.current = null;
		}
	};

	const stopEngineWorker = () => {
		if (engineMoveWorkerRef.current) {
			engineMoveWorkerRef.current.terminate();
			engineMoveWorkerRef.current = null;
		}
	};

	const resetEngineState = () => {
		engineBusyRef.current = false;
		lastEngineFenRef.current = null;
		setEngineThinking(false);
		clearEngineTimeout();
		stopEngineWorker();
	};

	useEffect(() => {
		setLocalSavedGames(Object.keys(localStorage));
		if (Object.keys(localStorage).includes(params.gameId)) {
			loadLocalGame(params.gameId);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		// const mongoSave = mongoSavedGames.find(save=> save.gameId === params.gameId)
		if (mongoSavedGames.find((save) => save.gameId === params.gameId)) {
			loadMongoGame(params.gameId);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const loadLocalGame = (key) => {
		const savedFen = localStorage.getItem(key);
		if (!savedFen) return;
		game.load(savedFen);
		setFen(game.fen());
		setOver("");
		resetEngineState();
	};

	const loadMongoGame = (key) => {
		const mongoSave = mongoSavedGames.find((save) => save.gameId === key);
		if (!mongoSave?.fen) return;
		game.load(mongoSave.fen);
		setFen(game.fen());
		setOver("");
		resetEngineState();
	};

	const maybeTriggerEngineMove = useCallback(() => {
		if (engineThinking || over) return;
		if (game.turn() !== engineColor) return;

		const positionCmd =
			game.fen() !== START_FEN
				? `position fen ${game.fen()}`
				: "position startpos";

		if (engineBusyRef.current) return;
		if (lastEngineFenRef.current === game.fen()) return;
		engineBusyRef.current = true;
		setEngineThinking(true);
		lastEngineFenRef.current = game.fen();
		if (engineTimeoutRef.current) {
			clearTimeout(engineTimeoutRef.current);
		}
		engineTimeoutRef.current = setTimeout(() => {
			engineBusyRef.current = false;
			setEngineThinking(false);
			if (engineMoveWorkerRef.current) {
				engineMoveWorkerRef.current.terminate();
				engineMoveWorkerRef.current = null;
			}
		}, 5000);

		const baseUrl = import.meta.env.BASE_URL || "/";
		const worker = new Worker(`${baseUrl}stockfish.wasm.js`);
		engineMoveWorkerRef.current = worker;
		worker.addEventListener("message", (event) => {
			const line = typeof event.data === "string" ? event.data : "";
			if (line === "uciok") {
				worker.postMessage("isready");
				return;
			}
			if (line === "readyok") {
				worker.postMessage(positionCmd);
				worker.postMessage(`go depth ${engineDepth}`);
				return;
			}
			if (line.startsWith("bestmove")) {
				const best = line.split(" ")[1];
				if (best && best !== "(none)") {
					const from = best.slice(0, 2);
					const to = best.slice(2, 4);
					const promotion = best.slice(4, 5) || "q";
					makeAMoveRef.current?.({
						from,
						to,
						promotion,
					});
				}
				setEngineThinking(false);
				engineBusyRef.current = false;
				if (engineTimeoutRef.current) {
					clearTimeout(engineTimeoutRef.current);
					engineTimeoutRef.current = null;
				}
				worker.terminate();
				engineMoveWorkerRef.current = null;
			}
		});
		worker.postMessage("uci");
	}, [engineThinking, over, game, engineColor, engineDepth]);

	useEffect(() => {
		maybeTriggerEngineMove();
	}, [fen, maybeTriggerEngineMove]);

	// engine init moved below makeAMove for shared reset logic

	const fetchSaveMongo = async () => {
		try {
			const response = await fetch(
				`${import.meta.env.VITE_BACKEND_API}/savegame/${params.gameId}`,
				{
					withCredentials: true,
					credentials: "include",
					method: "POST",
					headers: {
						"Content-type": "application/json",
					},
					body: JSON.stringify({
						gameId: params.gameId,
						fen,
					}),
				},
			);
			const data = await response.json();
			// console.log(response);
			if (response.ok) {
				console.log("game saved mongo");
				console.log(data.data);
				handleMongoSavesChange(data.data);
				// setIsLoading(false);
				// console.log("set user in context here");
				// console.log(data);
				// return true;
				// return hashNavigate("/");
			} else {
				// messageApi.info("Error:", data.error);
				console.log("Error:", data.error);
				// return false;
			}
		} catch (error) {
			console.log("Error:", error);
		}
	};

	const fetchDeleteMongo = async (gameId) => {
		try {
			const response = await fetch(
				`${import.meta.env.VITE_BACKEND_API}/savegame/${gameId}`,
				{
					withCredentials: true,
					credentials: "include",
					method: "DELETE",
					headers: {
						"Content-type": "application/json",
					},
					// body: JSON.stringify({
					// 	gameId: params.gameId,
					// 	fen,
					// }),
				},
			);
			const data = await response.json();
			// console.log(response);
			if (response.ok) {
				console.log("game deleted mongo");
				// console.log(data.data);
				handleMongoSavesChange(data.data);
				// setIsLoading(false);
				// console.log("set user in context here");
				// console.log(data);
				// return true;
				// return hashNavigate("/");
			} else {
				// messageApi.info("Error:", data.error);
				console.log("Error:", data.error);
				// return false;
			}
		} catch (error) {
			console.log("Error:", error);
		}
	};

	const makeAMove = useCallback(
		(move) => {
			try {
				const result = game.move(move);
				setFen(game.fen());

				if (game.isGameOver()) {
					if (game.isCheckmate()) {
						const winnerColor = game.turn() === "w" ? "b" : "w";
						setOver(
							winnerColor === humanColor
								? "You won by checkmate."
								: "You lost by checkmate.",
						);
					} else if (game.isDraw()) {
						setOver("Draw.");
					} else if (game.isStalemate()) {
						setOver("Draw by stalemate.");
					} else {
						setOver("Game over.");
					}
				} else {
					setOver("");
				}

				return result;
			} catch (e) {
				return null;
			}
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[game, maybeTriggerEngineMove],
	);

	useEffect(() => {
		makeAMoveRef.current = makeAMove;
	}, [makeAMove]);

	function getMoveOptions(square) {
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
	}

	function onSquareClick(square) {
		if (over || engineThinking || game.turn() !== humanColor) return;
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
				(m) => m.from === moveFrom && m.to === square,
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
			setMoveFrom(null);
			setMoveTo(null);
			setOptionSquares({});
			return;
		}
	}

	function onPromotionPieceSelect(piece) {
		if (over || engineThinking || game.turn() !== humanColor) return false;
		const moveData = {
			from: moveFrom,
			to: moveTo,
			color: game.turn(),
			promotion: piece[1].toLowerCase() ?? "q",
		};
		makeAMove(moveData);

		setMoveFrom(null);
		setMoveTo(null);
		setShowPromotionDialog(false);
		setOptionSquares({});
		return true;
	}

	return (
		<Row gutter={[16, 16]}>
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
					<Space
						direction="vertical"
						size="middle"
						style={{ width: "100%" }}
					>
						<Space
							align="center"
							style={{
								width: "100%",
								justifyContent: "space-between",
							}}
						>
							<Typography.Title level={4} style={{ margin: 0 }}>
								Single Player
							</Typography.Title>
							{user && <Tag color="blue">@{user.username}</Tag>}
						</Space>
						<Row gutter={[12, 12]}>
							<Col span={12}>
								<Statistic
									title="Status"
									value={
										over
											? "Game Over"
											: engineThinking
												? "Thinking"
												: game.inCheck()
													? "Check"
													: "Active"
									}
									valueStyle={{
										color: token.colorText,
									}}
								/>
							</Col>
							<Col span={12}>
								<Statistic
									title="To Move"
									value={turn === "w" ? "White" : "Black"}
									valueStyle={{
										color: token.colorText,
									}}
									prefix={
										turn === "w" ? (
											<img src={white} height={20} />
										) : (
											<img src={black} height={20} />
										)
									}
								/>
							</Col>
							<Col span={24}>
								<Typography.Text type="secondary">
									Result: {over || "In Progress"}
								</Typography.Text>
							</Col>
						</Row>
						<div>
							<Space
								align="center"
								style={{
									width: "100%",
									justifyContent: "space-between",
								}}
							>
								<Typography.Text type="secondary">
									Difficulty
								</Typography.Text>
								<Select
									style={{ width: 180 }}
									value={engineDepth}
									onChange={(value) => setEngineDepth(value)}
									options={[
										{ value: 8, label: "Easy" },
										{ value: 12, label: "Medium" },
										{ value: 16, label: "Hard" },
										{ value: 20, label: "Expert" },
									]}
								/>
							</Space>
						</div>
						<Space
							direction="vertical"
							size="small"
							style={{ width: "100%" }}
						>
							<Button
								block
								onClick={() => {
									hashNavigate("/");
								}}
							>
								Home
							</Button>
							<Button
								block
								onClick={() => {
									game.reset();
									setFen(game.fen());
									setOver("");
									setMoveFrom(null);
									setMoveTo(null);
									setMoveSquares({});
									setOptionSquares({});
									resetEngineState();
									setEngineThinking(false);
									engineBusyRef.current = false;
									lastEngineFenRef.current = null;
									if (engineMoveWorkerRef.current) {
										engineMoveWorkerRef.current.terminate();
										engineMoveWorkerRef.current = null;
									}
									if (engineTimeoutRef.current) {
										clearTimeout(engineTimeoutRef.current);
										engineTimeoutRef.current = null;
									}
								}}
							>
								Reset
							</Button>
							<Button
								block
								type="primary"
								onClick={() => {
									localStorage.setItem(
										params.gameId,
										game.fen(),
									);
									setLocalSavedGames(
										Object.keys(localStorage),
									);
								}}
							>
								Save Local
							</Button>
							{user && (
								<Button
									block
									type="primary"
									onClick={() => {
										fetchSaveMongo();
									}}
								>
									Save Cloud
								</Button>
							)}
						</Space>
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
					<div
						style={{
							...boardWrapper,
							display: "flex",
							flexDirection: "column",
							gap: 12,
						}}
					>
						<div
							style={{
								display: "flex",
								justifyContent: "center",
								alignItems: "center",
								minHeight: 32,
							}}
						>
							{engineThinking && <Spin />}
							{!engineThinking && over && (
								<Alert
									showIcon={false}
									type={outcomeType}
									message={over}
									style={{ textAlign: "center" }}
								/>
							)}
						</div>
						{/* {window.location.origin} */}
						<Chessboard
							id="ClickToMove"
							animationDuration={200}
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
									Saved Games (Local)
								</Typography.Title>
							}
							pagination={{
								pageSize: 4,
								size: "small",
							}}
							bordered
							dataSource={localSavedGames}
							renderItem={(item) => (
								<List.Item>
									<Typography.Link
										target="_blank"
										onClick={() => {
											hashNavigate(`/single/${item}`);
											loadLocalGame(item);
										}}
									>
										{item}
									</Typography.Link>

									<Button
										size="small"
										onClick={() => {
											localStorage.removeItem(item);
											setLocalSavedGames(
												Object.keys(localStorage),
											);
										}}
									>
										<DeleteOutlined />
									</Button>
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
									Saved Games (mongoDB)
								</Typography.Title>
							}
							pagination={{
								pageSize: 4,
								size: "small",
							}}
							bordered
							dataSource={mongoSavedGames}
							renderItem={(item) => (
								<List.Item>
									<Typography.Link
										target="_blank"
										onClick={() => {
											hashNavigate(
												`/single/${item.gameId}`,
											);
											loadMongoGame(item.gameId);
										}}
									>
										{item.gameId}
									</Typography.Link>

									<Button
										size="small"
										onClick={() => {
											fetchDeleteMongo(item.gameId);
										}}
									>
										<DeleteOutlined />
									</Button>
								</List.Item>
							)}
						/>
					</Col>
				</Row>
				{/* </Card> */}
			</Col>
		</Row>
	);
};

SingleGame.propTypes = {
	mongoSavedGames: PropTypes.array,
	handleMongoSavesChange: PropTypes.func,
};

export default SingleGame;
