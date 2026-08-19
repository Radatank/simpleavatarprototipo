// ============================================================
// SIMPLE AVATAR
// app.js
//
// Estructura:
//
// 1. Configuración
// 2. Módulo de avatares
// 3. Movimiento
// 4. Relaciones
// 5. Chat
// 6. API para Streamer.bot
// 7. Streamer.bot
// ============================================================


// ============================================================
// 1. CONFIGURACIÓN
// ============================================================

const container =
    document.getElementById(
        "avatars-container"
    );


// ------------------------------------------------------------
// Sprites
// ------------------------------------------------------------

const AvatarSprites = {

    default: {

        idle: [
            "avatars/idle_01.png",
            "avatars/idle_02.png",
            "avatars/idle_03.png",
            "avatars/idle_04.png",
            "avatars/idle_05.png"
        ],

        walk: [
            "avatars/walk_01.png",
            "avatars/walk_02.png",
            "avatars/walk_03.png",
            "avatars/walk_04.png",
            "avatars/walk_05.png"
        ],

        jump: [
            "avatars/jump_01.png",
            "avatars/jump_02.png",
            "avatars/jump_03.png"
        ]
    }

};


// ------------------------------------------------------------
// Personajes canjeables (recompensa de puntos vía Streamer.bot)
// ------------------------------------------------------------
//
// Cada avatar arranca con el skin "default" de arriba. Cuando
// alguien canjea la recompensa "!avatar<N>" (N entre 1 y
// CHARACTER_COUNT), se le asigna el set de sprites char01,
// char02, etc. Todavía no tenés los PNG: cuando los tengas,
// simplemente creá la carpeta correspondiente para cada
// personaje con estos 13 archivos (mismo tamaño que los de
// "default", 150×210px, mirando a la derecha):
//
//   avatars/characters/char01/idle_01.png ... idle_05.png
//   avatars/characters/char01/walk_01.png ... walk_05.png
//   avatars/characters/char01/jump_01.png ... jump_03.png
//   avatars/characters/char02/...
//   ...hasta char40
//
// Mientras no exista la carpeta de un personaje, ese hueco
// simplemente no tendrá imagen (se verá roto) hasta que agregues
// los archivos — no hace falta tocar el código para cada uno.

const CHARACTER_COUNT = 40;

function characterId(n) {

    return (
        "char" +
        String(n).padStart(2, "0")
    );
}

for (
    let i = 1;
    i <= CHARACTER_COUNT;
    i++
) {

    const id =
        characterId(i);

    const folder =
        `avatars/characters/${id}`;

    AvatarSprites[id] = {

        idle: [1, 2, 3, 4, 5].map(
            n => `${folder}/idle_0${n}.png`
        ),

        walk: [1, 2, 3, 4, 5].map(
            n => `${folder}/walk_0${n}.png`
        ),

        jump: [1, 2, 3].map(
            n => `${folder}/jump_0${n}.png`
        )
    };
}


// ------------------------------------------------------------
// Dimensiones
// ------------------------------------------------------------

const AVATAR_WIDTH = 150;

const EDGE_MARGIN = 60;


// ------------------------------------------------------------
// Límites
// ------------------------------------------------------------

const MAX_AVATARS = 40;

const INACTIVITY_TIMEOUT_MS =
    10 * 60 * 1000;


// ------------------------------------------------------------
// Relaciones
// ------------------------------------------------------------

const LOVE_DISTANCE = 170;

const HATE_DISTANCE = 320;

const RELATIONSHIP_CHECK =
    500;

// Si un avatar lleva esto de tiempo sin avanzar (px) pese a que
// su relación lo sigue queriendo mover, lo consideramos
// "atascado" (normalmente contra un borde de pantalla) y lo
// mandamos derecho a la otra punta para destrabar el bucle.
const STUCK_THRESHOLD_PX = 8;
const STUCK_TIME_MS = 1500;

// Cuánto dura la "escapada" hacia la otra esquina antes de que
// la relación pueda volver a tomar el control del destino.
const ESCAPE_COOLDOWN_MS = 2000;


// ============================================================
// 2. UTILIDADES
// ============================================================

function clampToScreen(x) {

    return Math.max(
        EDGE_MARGIN,

        Math.min(
            window.innerWidth -
            AVATAR_WIDTH -
            EDGE_MARGIN,

            x
        )
    );
}


// ------------------------------------------------------------
// Distancia entre avatares
// ------------------------------------------------------------

function avatarDistance(a, b) {

    return Math.abs(
        a.x - b.x
    );
}


// ============================================================
// 3. MÓDULO DE AVATARES
// ============================================================
//
// Todo lo relacionado con personajes vive aquí.
//
// No existe "colisión física".
// Los avatares pueden atravesarse.
// El sistema solamente utiliza una preferencia de destino
// para evitar que todos terminen exactamente en el mismo sitio.
// ============================================================

const AvatarModule = (() => {

    const avatars =
        new Map();


    // ========================================================
    // AVATAR
    // ========================================================

    class Avatar {

        constructor(name) {

            this.name =
                name;


            // ------------------------------------------------
            // Personalidad
            // ------------------------------------------------

            this.speed =
                0.7 +
                Math.random() * 1.8;

            this.pauseMin =
                700 +
                Math.random() * 1800;

            this.pauseMax =
                2200 +
                Math.random() * 3500;

            this.walkChance =
                0.55 +
                Math.random() * 0.35;

            this.jumpChance =
                0.05 +
                Math.random() * 0.18;


            // ------------------------------------------------
            // Estado
            // ------------------------------------------------

            this.state =
                "walk";

            this.facing =
                1;

            this.frame =
                0;

            this.lastFrameTime =
                0;

            this.entering =
                true;

            this.exiting =
                false;

            this.jumping =
                false;


            // ------------------------------------------------
            // Personaje (skin canjeable)
            // ------------------------------------------------

            this.skin =
                "default";


            // ------------------------------------------------
            // Chat
            // ------------------------------------------------

            this.speechTimer =
                null;


            // ------------------------------------------------
            // Actividad
            // ------------------------------------------------

            this.lastActive =
                performance.now();


            // ------------------------------------------------
            // Relaciones
            // ------------------------------------------------

            this.relationship =
                null;

            this.nextRelationshipCheck =
                0;

            this.lastHeart =
                0;

            // Detección de "atascado" contra un borde mientras
            // persigue/huye (ver updateRelationship).
            this.stuckSince =
                null;

            this.stuckReferenceX =
                null;

            this.escapeUntil =
                0;


            // ------------------------------------------------
            // Próxima decisión
            // ------------------------------------------------

            this.nextDecision =
                performance.now() +
                this.pauseMin +
                Math.random() * 1500;


            // ------------------------------------------------
            // Entrada aleatoria
            // ------------------------------------------------

            this.entrySide =
                Math.random() < 0.5
                    ? "left"
                    : "right";


            if (
                this.entrySide ===
                "left"
            ) {

                this.x =
                    -AVATAR_WIDTH - 30;

                this.facing =
                    1;

            } else {

                this.x =
                    window.innerWidth + 30;

                this.facing =
                    -1;
            }


            // ------------------------------------------------
            // Destino inicial
            // ------------------------------------------------

            this.targetX =
                chooseSpawnPosition();


            // ------------------------------------------------
            // HTML
            // ------------------------------------------------

            this.element =
                document.createElement(
                    "div"
                );

            this.element.className =
                "avatar";

            this.element.style.opacity =
                "0";


            this.body =
                document.createElement(
                    "img"
                );

            this.body.className =
                "avatar-body";

            this.body.alt =
                name;


            this.nameElement =
                document.createElement(
                    "div"
                );

            this.nameElement.className =
                "username";

            this.nameElement.textContent =
                name;


            this.speechBubble =
                document.createElement(
                    "div"
                );

            this.speechBubble.className =
                "speech-bubble";


            this.element.appendChild(
                this.body
            );

            this.element.appendChild(
                this.nameElement
            );

            this.element.appendChild(
                this.speechBubble
            );


            container.appendChild(
                this.element
            );


            this.setFacing();

            this.setState(
                "walk"
            );

            this.updatePosition();


            requestAnimationFrame(
                () => {

                    this.element.style.transition =
                        "opacity 0.35s ease";

                    this.element.style.opacity =
                        "1";
                }
            );
        }


        // ====================================================
        // DIRECCIÓN
        // ====================================================

        setFacing() {

            this.body.style.transform =
                this.facing === 1
                    ? "scaleX(1)"
                    : "scaleX(-1)";
        }


        // ====================================================
        // ESTADO
        // ====================================================

        setState(state) {

            this.state =
                state;

            this.frame =
                0;

            this.body.src =
                (
                    AvatarSprites[
                        this.skin
                    ] ||
                    AvatarSprites.default
                )[
                    state
                ][0];
        }


        // ====================================================
        // PERSONAJE
        // ====================================================

        setSkin(skinId) {

            skinId =
                String(
                    skinId ?? ""
                ).trim();

            // Acepta tanto "char07" como directamente "7"/"07",
            // que es lo más cómodo de mandar desde Streamer.bot.
            if (
                /^\d+$/.test(
                    skinId
                )
            ) {

                skinId =
                    characterId(
                        parseInt(
                            skinId,
                            10
                        )
                    );
            }

            if (
                !AvatarSprites[
                    skinId
                ]
            ) {
                return false;
            }

            this.skin =
                skinId;

            this.frame =
                0;

            this.body.src =
                AvatarSprites[
                    skinId
                ][
                    this.state
                ][0];

            return true;
        }


        // ====================================================
        // ANIMACIÓN
        // ====================================================

        updateAnimation(time) {

            const delay =
                this.state === "walk"
                    ? 90
                    : this.state === "idle"
                        ? 250
                        : 120;


            if (
                time -
                this.lastFrameTime <
                delay
            ) {
                return;
            }


            const frames =
                (
                    AvatarSprites[
                        this.skin
                    ] ||
                    AvatarSprites.default
                )[
                    this.state
                ];


            this.frame =
                (
                    this.frame + 1
                ) %
                frames.length;


            this.body.src =
                frames[
                    this.frame
                ];


            this.lastFrameTime =
                time;
        }


        // ====================================================
        // MOVIMIENTO ALEATORIO
        // ====================================================

        chooseDestination() {

            this.targetX =
                chooseDestination(
                    this
                );


            this.speed =
                0.7 +
                Math.random() * 1.8;


            this.setState(
                "walk"
            );
        }


        // ====================================================
        // RELACIONES
        // ====================================================

        setRelationship(
            type,
            targetName
        ) {

            targetName =
                String(
                    targetName || ""
                ).trim();


            if (
                !targetName ||
                targetName === this.name ||
                !avatars.has(targetName)
            ) {

                return false;
            }


            if (
                type !== "love" &&
                type !== "hate"
            ) {

                return false;
            }


            this.relationship = {

                type,

                targetName
            };


            this.nextRelationshipCheck =
                0;


            this.setState(
                "walk"
            );


            return true;
        }


        clearRelationship() {

            this.relationship =
                null;
        }


        // ====================================================
        // AMOR MUTUO
        // ====================================================

        isMutualLove() {

            if (
                !this.relationship ||
                this.relationship.type !==
                "love"
            ) {

                return false;
            }


            const target =
                avatars.get(
                    this.relationship.targetName
                );


            return !!(
                target &&
                target.relationship &&
                target.relationship.type ===
                "love" &&
                target.relationship.targetName ===
                this.name
            );
        }


        // Si es amor mutuo, uno de los dos "lidera" (sigue
        // caminando/decidiendo libremente por toda la pantalla)
        // y el otro lo sigue manteniendo LOVE_DISTANCE. Así la
        // pareja pasea junta en vez de quedarse pegada apenas
        // se alcanzan. El criterio de quién lidera es arbitrario
        // pero estable (orden alfabético) para que no cambie de
        // frame a frame.
        isMutualLoveLeader() {

            if (
                !this.isMutualLove()
            ) {
                return false;
            }

            return (
                this.name <
                this.relationship.targetName
            );
        }


        showLoveHeart() {

            const heart =
                document.createElement(
                    "div"
                );


            heart.className =
                "love-heart";


            heart.textContent =
                "❤️";


            this.element.appendChild(
                heart
            );


            setTimeout(
                () => heart.remove(),
                1200
            );
        }


        // ====================================================
        // MOVIMIENTO DE RELACIÓN
        // ====================================================

        updateRelationship(time) {

            if (
                !this.relationship
            ) {

                return false;
            }


            const target =
                avatars.get(
                    this.relationship.targetName
                );


            if (
                !target ||
                target.exiting
            ) {

                this.relationship =
                    null;

                this.stuckSince =
                    null;

                this.stuckReferenceX =
                    null;

                return false;
            }


            // --------------------------------------------------
            // AMOR MUTUO: el "líder" pasea libremente por toda
            // la pantalla (deja que IDLE/WALK decidan como si no
            // tuviera relación) y el otro lo sigue más abajo,
            // así la pareja no se queda pegada apenas se alcanza.
            // --------------------------------------------------

            if (
                this.isMutualLoveLeader()
            ) {

                if (
                    time -
                    this.lastHeart >
                    2200 +
                    Math.random() * 1800
                ) {

                    this.showLoveHeart();

                    this.lastHeart =
                        time;
                }

                this.stuckSince =
                    null;

                this.stuckReferenceX =
                    null;

                return false;
            }


            // Está terminando de escapar hacia la otra esquina:
            // no le pisamos el destino hasta que llegue.
            if (
                time <
                this.escapeUntil
            ) {

                return true;
            }


            if (
                time <
                this.nextRelationshipCheck
            ) {

                return true;
            }


            this.nextRelationshipCheck =
                time +
                RELATIONSHIP_CHECK;


            const diff =
                target.x -
                this.x;


            const distance =
                Math.abs(
                    diff
                );

            const mutualLove =
                this.relationship.type ===
                "love" &&
                this.isMutualLove();

            const shouldMove =
                this.relationship.type ===
                "love"
                    ? distance >
                      LOVE_DISTANCE + 20
                    : distance <
                      HATE_DISTANCE;


            if (
                !shouldMove
            ) {

                // A la distancia que quería: contento, no está
                // atascado.
                this.setState(
                    "idle"
                );

                this.stuckSince =
                    null;

                this.stuckReferenceX =
                    null;


                if (
                    mutualLove &&
                    time -
                    this.lastHeart >
                    2200 +
                    Math.random() * 1800
                ) {

                    this.showLoveHeart();

                    this.lastHeart =
                        time;
                }


                return true;
            }


            // --------------------------------------------------
            // DETECCIÓN DE ATASCO
            //
            // Sigue queriendo moverse pero casi no avanza (por
            // ej. "amo a quien me odia": ambos quedan pegados
            // contra el mismo borde). Si pasan 1.5s así, se
            // destraba yendo directo a la otra punta de la
            // pantalla.
            // --------------------------------------------------

            if (
                this.stuckReferenceX ===
                null
            ) {

                this.stuckReferenceX =
                    this.x;

                this.stuckSince =
                    time;

            } else if (
                Math.abs(
                    this.x -
                    this.stuckReferenceX
                ) >
                STUCK_THRESHOLD_PX
            ) {

                this.stuckReferenceX =
                    this.x;

                this.stuckSince =
                    time;

            } else if (
                time -
                this.stuckSince >=
                STUCK_TIME_MS
            ) {

                const goRight =
                    this.x <
                    window.innerWidth / 2;

                this.targetX =
                    clampToScreen(
                        goRight
                            ? window.innerWidth -
                              AVATAR_WIDTH -
                              EDGE_MARGIN
                            : EDGE_MARGIN
                    );

                this.facing =
                    goRight ? 1 : -1;

                this.setFacing();

                this.setState(
                    "walk"
                );

                this.escapeUntil =
                    time +
                    ESCAPE_COOLDOWN_MS;

                this.stuckSince =
                    null;

                this.stuckReferenceX =
                    null;

                return true;
            }


            // ------------------------------------------------
            // ❤️ AMOR
            // ------------------------------------------------

            if (
                this.relationship.type ===
                "love"
            ) {

                this.targetX =
                    clampToScreen(
                        target.x -
                        Math.sign(diff) *
                        LOVE_DISTANCE
                    );


                this.facing =
                    diff > 0
                        ? 1
                        : -1;


                this.setFacing();

                this.setState(
                    "walk"
                );


                if (
                    mutualLove &&
                    time -
                    this.lastHeart >
                    2200 +
                    Math.random() * 1800
                ) {

                    this.showLoveHeart();

                    this.lastHeart =
                        time;
                }


                return true;
            }


            // ------------------------------------------------
            // 😡 ODIO
            // ------------------------------------------------

            if (
                this.relationship.type ===
                "hate"
            ) {

                const direction =
                    diff > 0
                        ? -1
                        : 1;


                this.facing =
                    direction;


                this.setFacing();


                this.targetX =
                    clampToScreen(
                        this.x +
                        direction *
                        180
                    );


                this.setState(
                    "walk"
                );


                return true;
            }


            return false;
        }


        // ====================================================
        // SALTO
        // ====================================================

        jump() {

            if (
                this.jumping
            ) {
                return;
            }


            this.jumping =
                true;


            this.setState(
                "jump"
            );


            this.element.style.transition =
                "bottom 0.25s ease";


            this.element.style.bottom =
                "170px";


            setTimeout(
                () => {

                    this.element.style.bottom =
                        "50px";

                },
                250
            );


            setTimeout(
                () => {

                    this.jumping =
                        false;

                    this.chooseDestination();

                },
                500
            );
        }


        // ====================================================
        // ACTUALIZACIÓN
        // ====================================================

        update(time) {

            if (
                this.exiting
            ) {
                return;
            }


            // ------------------------------------------------
            // Entrada
            // ------------------------------------------------

            if (
                this.entering
            ) {

                const distance =
                    this.targetX -
                    this.x;


                if (
                    Math.abs(distance) >
                    2
                ) {

                    const direction =
                        distance > 0
                            ? 1
                            : -1;


                    this.facing =
                        direction;


                    this.setFacing();


                    this.x +=
                        direction *
                        Math.min(
                            this.speed,
                            Math.abs(
                                distance
                            )
                        );


                    this.updatePosition();

                } else {

                    this.x =
                        this.targetX;

                    this.entering =
                        false;

                    this.setState(
                        "idle"
                    );


                    this.nextDecision =
                        time +
                        this.pauseMin +
                        Math.random() *
                        (
                            this.pauseMax -
                            this.pauseMin
                        );
                }


                this.updateAnimation(
                    time
                );

                return;
            }


            // ------------------------------------------------
            // Relaciones
            // ------------------------------------------------

            if (
                this.relationship &&
                !this.jumping
            ) {

                this.updateRelationship(
                    time
                );
            }


            // ------------------------------------------------
            // IDLE
            // ------------------------------------------------

            if (
                this.state === "idle" &&
                !this.jumping
            ) {

                if (
                    (
                        !this.relationship ||
                        this.isMutualLoveLeader()
                    ) &&
                    time >=
                    this.nextDecision
                ) {

                    const roll =
                        Math.random();


                    if (
                        roll <
                        this.jumpChance
                    ) {

                        this.jump();

                    } else if (
                        roll <
                        this.jumpChance +
                        this.walkChance
                    ) {

                        this.chooseDestination();

                    } else {

                        this.nextDecision =
                            time +
                            this.pauseMin +
                            Math.random() *
                            (
                                this.pauseMax -
                                this.pauseMin
                            );
                    }
                }
            }


            // ------------------------------------------------
            // WALK
            // ------------------------------------------------

            if (
                this.state === "walk" &&
                !this.jumping
            ) {

                const distance =
                    this.targetX -
                    this.x;


                if (
                    Math.abs(distance) <=
                    2
                ) {

                    this.x =
                        this.targetX;

                    this.setState(
                        "idle"
                    );


                    this.nextDecision =
                        time +
                        this.pauseMin +
                        Math.random() *
                        (
                            this.pauseMax -
                            this.pauseMin
                        );

                } else {

                    this.facing =
                        distance > 0
                            ? 1
                            : -1;


                    this.setFacing();


                    this.x +=
                        this.facing *
                        this.speed;


                    // IMPORTANTE:
                    // NO hay applySeparation().
                    // Los personajes pueden atravesarse.


                    this.x =
                        clampToScreen(
                            this.x
                        );


                    this.updatePosition();
                }
            }


            this.updateAnimation(
                time
            );
        }


        // ====================================================
        // POSICIÓN
        // ====================================================

        updatePosition() {

            this.element.style.left =
                `${this.x}px`;
        }


        // ====================================================
        // CHAT
        // ====================================================

        say(
            message,
            duration = 5000
        ) {

            this.lastActive =
                performance.now();


            message =
                String(
                    message ?? ""
                ).trim();


            if (
                !message
            ) {
                return;
            }


            if (
                message.length >
                180
            ) {

                message =
                    message.slice(
                        0,
                        179
                    ) +
                    "…";
            }


            if (
                this.speechTimer
            ) {

                clearTimeout(
                    this.speechTimer
                );
            }


            message =
                convertEmojiShortcodes(
                    message
                );


            this.speechBubble.textContent =
                message;


            this.speechBubble.classList.remove(
                "show",
                "speech-pop"
            );


            void this.speechBubble.offsetWidth;


            this.speechBubble.classList.add(
                "show",
                "speech-pop"
            );


            this.speechTimer =
                setTimeout(
                    () => {

                        this.speechBubble.classList.remove(
                            "show",
                            "speech-pop"
                        );

                        this.speechTimer =
                            null;

                    },
                    duration
                );
        }


        // ====================================================
        // ELIMINAR
        // ====================================================

        remove() {

            if (
                this.exiting
            ) {
                return;
            }


            this.exiting =
                true;


            if (
                this.speechTimer
            ) {

                clearTimeout(
                    this.speechTimer
                );
            }


            const direction =
                this.entrySide ===
                "left"
                    ? -1
                    : 1;


            this.facing =
                direction;


            this.setFacing();


            this.setState(
                "walk"
            );


            const exitSpeed =
                Math.max(
                    1.2,
                    this.speed
                );


            const exitLoop =
                () => {

                    if (
                        !this.element.isConnected
                    ) {
                        return;
                    }


                    this.x +=
                        direction *
                        exitSpeed;


                    this.updatePosition();


                    this.updateAnimation(
                        performance.now()
                    );


                    const outside =
                        direction === -1
                            ? this.x <
                              -AVATAR_WIDTH -
                              40
                            : this.x >
                              window.innerWidth +
                              40;


                    if (
                        outside
                    ) {

                        this.element.remove();

                        return;
                    }


                    requestAnimationFrame(
                        exitLoop
                    );
                };


            exitLoop();
        }
    }


    // ========================================================
    // MANAGER
    // ========================================================

    function spawn(name) {

        name =
            String(
                name || ""
            ).trim();


        if (
            !name
        ) {
            return null;
        }


        if (
            avatars.has(name)
        ) {

            const avatar =
                avatars.get(name);


            avatar.lastActive =
                performance.now();


            return avatar;
        }


        // ----------------------------------------------------
        // Límite
        // ----------------------------------------------------

        if (
            avatars.size >=
            MAX_AVATARS
        ) {

            let oldest =
                null;

            let oldestTime =
                Infinity;


            avatars.forEach(
                (
                    avatar,
                    avatarName
                ) => {

                    if (
                        avatar.lastActive <
                        oldestTime
                    ) {

                        oldestTime =
                            avatar.lastActive;

                        oldest =
                            avatarName;
                    }
                }
            );


            if (
                oldest
            ) {

                remove(
                    oldest
                );
            }
        }


        const avatar =
            new Avatar(name);


        avatars.set(
            name,
            avatar
        );


        return avatar;
    }


    function remove(name) {

        const avatar =
            avatars.get(
                name
            );


        if (
            !avatar
        ) {
            return;
        }


        avatar.remove();

        avatars.delete(
            name
        );
    }


    function get(name) {

        return avatars.get(
            String(name).trim()
        );
    }


    function list() {

        return [
            ...avatars.keys()
        ];
    }


    return {

        Avatar,

        avatars,

        spawn,

        remove,

        get,

        list
    };

})();


const avatars =
    AvatarModule.avatars;


// ============================================================
// 4. SISTEMA DE POSICIONES
// ============================================================
//
// Aquí está la diferencia importante.
//
// NO bloqueamos posiciones.
// NO empujamos personajes.
//
// Simplemente intentamos que los nuevos destinos tengan
// cierta variedad para evitar que todos elijan el mismo punto.
// ============================================================

function chooseSpawnPosition() {

    const min =
        EDGE_MARGIN;

    const max =
        Math.max(
            min,
            window.innerWidth -
            AVATAR_WIDTH -
            EDGE_MARGIN
        );


    return (
        min +
        Math.random() *
        Math.max(
            1,
            max - min
        )
    );
}


function chooseDestination(self) {

    const min =
        EDGE_MARGIN;

    const max =
        Math.max(
            min,
            window.innerWidth -
            AVATAR_WIDTH -
            EDGE_MARGIN
        );


    const candidates = [];


    for (
        let i = 0;
        i < 12;
        i++
    ) {

        candidates.push(
            min +
            Math.random() *
            Math.max(
                1,
                max - min
            )
        );
    }


    // Preferimos puntos que no estén demasiado cerca.
    // PERO no los bloqueamos.
    //
    // Esto evita el amontonamiento sin crear colisión.

    let best =
        candidates[0];

    let bestScore =
        -Infinity;


    for (
        const candidate
        of candidates
    ) {

        let score =
            Math.random() * 80;


        avatars.forEach(
            other => {

                if (
                    other === self ||
                    other.exiting
                ) {
                    return;
                }


                const distance =
                    Math.abs(
                        candidate -
                        other.x
                    );


                // Cuanto más lejos, mejor.
                score +=
                    Math.min(
                        distance,
                        300
                    );
            }
        );


        if (
            score >
            bestScore
        ) {

            bestScore =
                score;

            best =
                candidate;
        }
    }


    return best;
}


// ============================================================
// 5. API PÚBLICA
// ============================================================

window.avatarAPI = {

    spawn(name) {

        return AvatarModule.spawn(
            name
        );
    },


    remove(name) {

        AvatarModule.remove(
            name
        );
    },


    jump(name) {

        const avatar =
            AvatarModule.get(
                name
            );


        if (
            avatar
        ) {

            avatar.jump();
        }
    },


    say(
        name,
        message,
        duration = 5000
    ) {

        const avatar =
            AvatarModule.get(
                name
            );


        if (
            avatar
        ) {

            avatar.say(
                message,
                duration
            );
        }
    },


    love(
        name,
        targetName
    ) {

        const avatar =
            AvatarModule.get(
                name
            );


        if (
            !avatar
        ) {
            return false;
        }


        return avatar.setRelationship(
            "love",
            targetName
        );
    },


    hate(
        name,
        targetName
    ) {

        const avatar =
            AvatarModule.get(
                name
            );


        if (
            !avatar
        ) {
            return false;
        }


        return avatar.setRelationship(
            "hate",
            targetName
        );
    },


    clearRelationship(name) {

        const avatar =
            AvatarModule.get(
                name
            );


        if (
            avatar
        ) {

            avatar.clearRelationship();
        }
    },


    // Asigna un personaje (1 a CHARACTER_COUNT, o "charNN") a un
    // usuario. Si todavía no tiene avatar en pantalla, lo crea.
    // Devuelve false si el número/id de personaje no existe.
    setCharacter(
        name,
        characterIdOrNumber
    ) {

        const avatar =
            AvatarModule.spawn(
                name
            );


        if (
            !avatar
        ) {
            return false;
        }


        return avatar.setSkin(
            characterIdOrNumber
        );
    },


    list() {

        return AvatarModule.list();
    }
};


// ============================================================
// 6. EMOJIS
// ============================================================

const emojiShortcodes = {

    smile: "😄",
    happy: "😄",
    grin: "😁",
    laugh: "😂",
    joy: "😂",
    rofl: "🤣",
    wink: "😉",
    blush: "😊",
    love: "🥰",
    heart: "❤️",
    fire: "🔥",
    clap: "👏",
    pray: "🙏",
    wave: "👋",
    thumbs_up: "👍",
    thumbsup: "👍",
    thumbs_down: "👎",
    eyes: "👀",
    skull: "💀",
    ghost: "👻",
    party: "🥳",
    tada: "🎉",
    rocket: "🚀",
    gaming: "🎮",
    game: "🎮",
    star: "⭐",
    sparkles: "✨",
    cry: "😢",
    sob: "😭",
    angry: "😠",
    rage: "😡",
    scream: "😱",
    thinking: "🤔",
    cool: "😎"
};


function convertEmojiShortcodes(
    message
) {

    return message.replace(
        /:([a-zA-Z0-9_+-]+):/g,
        (
            full,
            code
        ) => {

            return (
                emojiShortcodes[
                    code.toLowerCase()
                ] ??
                "🐔"
            );
        }
    );
}


// ============================================================
// 7. GAME LOOP
// ============================================================

function gameLoop(time) {

    avatars.forEach(
        avatar =>
            avatar.update(time)
    );


    requestAnimationFrame(
        gameLoop
    );
}


requestAnimationFrame(
    gameLoop
);


// ============================================================
// 8. INACTIVIDAD
// ============================================================

setInterval(
    () => {

        const now =
            performance.now();


        avatars.forEach(
            (
                avatar,
                name
            ) => {

                if (
                    now -
                    avatar.lastActive >
                    INACTIVITY_TIMEOUT_MS
                ) {

                    AvatarModule.remove(
                        name
                    );
                }
            }
        );

    },
    60 * 1000
);


// ============================================================
// 9. REDIMENSIONAR
// ============================================================

window.addEventListener(
    "resize",
    () => {

        avatars.forEach(
            avatar => {

                if (
                    avatar.exiting
                ) {
                    return;
                }


                avatar.x =
                    clampToScreen(
                        avatar.x
                    );


                avatar.updatePosition();
            }
        );
    }
);


// ============================================================
// 10. STREAMER.BOT
// ============================================================

const connectionStatus =
    document.getElementById(
        "connection-status"
    );


function setStreamerBotStatus(
    text,
    connected = false
) {

    if (
        !connectionStatus
    ) {
        return;
    }


    connectionStatus.textContent =
        `Streamer.bot: ${text}`;


    connectionStatus.style.background =
        connected
            ? "rgba(0,120,0,.75)"
            : "rgba(120,0,0,.75)";
}


function getYouTubeUserName(
    data
) {

    const user =
        data?.user ||
        data?.User ||
        data?.viewer ||
        data?.Viewer;


    const candidates = [

        user?.display,

        user?.name,

        user?.displayName,

        data?.display,

        data?.name,

        data?.username,

        data?.userName

    ];


    const name =
        candidates.find(
            value =>
                typeof value ===
                "string" &&
                value.trim()
        );


    return name
        ? name.trim()
        : null;
}


// ------------------------------------------------------------
// Saca el número de personaje (1..CHARACTER_COUNT) de un
// comando de Streamer.bot como "!avatar7" o "!avatar 7"
// (probamos tanto el texto del comando como el argumento).
// ------------------------------------------------------------

function extractCharacterNumber(
    ...sources
) {

    for (
        const source of sources
    ) {

        if (
            !source
        ) {
            continue;
        }

        const match =
            String(source).match(
                /(\d{1,2})/
            );


        if (
            !match
        ) {
            continue;
        }

        const n =
            parseInt(
                match[1],
                10
            );


        if (
            n >= 1 &&
            n <= CHARACTER_COUNT
        ) {

            return n;
        }
    }

    return null;
}


// ============================================================
// COMANDOS
// ============================================================

function handleChatCommand(
    name,
    message
) {

    const text =
        String(
            message ?? ""
        ).trim();


    // !amor Juan
    const love =
        text.match(
            /^!(?:love|amor)\s+(.+)$/i
        );


    if (
        love
    ) {

        const target =
            love[1].trim();


        avatarAPI.spawn(
            name
        );


        if (
            avatarAPI.love(
                name,
                target
            )
        ) {

            avatarAPI.say(
                name,
                `💕 ahora sigo a ${target}`
            );

        } else {

            avatarAPI.say(
                name,
                `No encuentro a ${target} 😕`
            );
        }


        return true;
    }


    // !odio Juan
    const hate =
        text.match(
            /^!(?:hate|odio)\s+(.+)$/i
        );


    if (
        hate
    ) {

        const target =
            hate[1].trim();


        avatarAPI.spawn(
            name
        );


        if (
            avatarAPI.hate(
                name,
                target
            )
        ) {

            avatarAPI.say(
                name,
                `💢 ahora evito a ${target}`
            );

        } else {

            avatarAPI.say(
                name,
                `No encuentro a ${target} 😕`
            );
        }


        return true;
    }


    // !paz
    if (
        /^!(?:paz|normal|ignorar)$/i
            .test(text)
    ) {

        avatarAPI.clearRelationship(
            name
        );


        avatarAPI.say(
            name,
            "🙂 vuelvo a la normalidad"
        );


        return true;
    }


    return false;
}


// ============================================================
// CONEXIÓN STREAMER.BOT
// ============================================================

let streamerBotClient =
    null;


try {

    streamerBotClient =
        new StreamerbotClient({

            host:
                "127.0.0.1",

            port:
                8080,

            endpoint:
                "/"
        });


    setStreamerBotStatus(
        "conectado",
        true
    );


    console.log(
        "[Streamer.bot] Cliente inicializado."
    );


    streamerBotClient.on(
        "YouTube.Message",
        ({ event, data }) => {

            console.log(
                "[Streamer.bot] YouTube.Message:",
                data
            );


            const name =
                getYouTubeUserName(
                    data
                );


            if (
                !name
            ) {

                return;
            }


            avatarAPI.spawn(
                name
            );


            const message =
                data?.message ??
                data?.Message ??
                data?.text ??
                data?.Text;


            if (
                message &&
                handleChatCommand(
                    name,
                    message
                )
            ) {

                return;
            }


            if (
                message
            ) {

                avatarAPI.say(
                    name,
                    message
                );
            }
        }
    );


    // Se dispara con CUALQUIER comando de Streamer.bot, incluida
    // la recompensa "!avatar<N>" que ya tenés armada (con su
    // trigger y el descuento de puntos). Buscamos el número de
    // personaje tanto en el nombre del comando ("!avatar7") como
    // en el resto del mensaje ("!avatar 7"), así funciona sin
    // importar cómo lo hayas configurado.
    streamerBotClient.on(
        "Command.Triggered",
        ({ event, data }) => {

            console.log(
                "[Streamer.bot] Command.Triggered:",
                data
            );


            const name =
                data?.user?.display ||
                data?.user?.name;


            if (
                !name
            ) {
                return;
            }


            const characterNumber =
                extractCharacterNumber(
                    data?.command,
                    data?.message,
                    data?.rawInput
                );


            if (
                characterNumber ===
                null
            ) {
                return;
            }


            if (
                avatarAPI.setCharacter(
                    name,
                    characterNumber
                )
            ) {

                avatarAPI.say(
                    name,
                    `🎭 ¡ahora soy el personaje ${characterNumber}!`
                );
            }
        }
    );


    streamerBotClient.on(
        "WebsocketClient.Close",
        () => {

            setStreamerBotStatus(
                "desconectado",
                false
            );
        }
    );


    streamerBotClient.on(
        "WebsocketClient.Open",
        () => {

            setStreamerBotStatus(
                "conectado",
                true
            );
        }
    );


}
catch (
    error
) {

    setStreamerBotStatus(
        "error",
        false
    );


    console.error(
        "[Streamer.bot]",
        error
    );
}