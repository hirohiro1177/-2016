//=============================================================================
// ArchiveGuard.js
//=============================================================================

/*:ja
 * @plugindesc v1.00 データ欠落時にゲームが固まらないようにする保護プラグイン
 * @author repair
 *
 * @help
 * このリポジトリはWayback Machine等から収集された不完全なデータ
 * (一部のマップ・素材のみ)で構成されています。そのため、収録されていない
 * マップへ場所移動すると、エンジン標準の挙動では「Now Loading...」のまま
 * 永久に停止します。このプラグインは以下を行います。
 *
 * 1. 場所移動の移動先マップが存在しない場合、移動を中止して
 *    メッセージを表示し、イベントを続行します。
 * 2. DataManager.loadDataFile が HTTP 404 等を無視する不具合を修正し、
 *    読み込み失敗を黙殺せず、エラー画面で報告するようにします。
 *
 * プラグインコマンドはありません。
 */

(function() {
    'use strict';

    var NOTICE = '（この先のマップは、公開データに収録されていません）';

    //-------------------------------------------------------------------------
    // Map existence check (synchronous HEAD request, cached)
    //-------------------------------------------------------------------------

    var mapExistsCache = {};

    function mapDataUrl(mapId) {
        return 'data/Map%1.json'.format(mapId.padZero(3));
    }

    function mapExists(mapId) {
        mapId = Number(mapId);
        if (!(mapId > 0)) { return true; }
        if (mapExistsCache.hasOwnProperty(mapId)) { return mapExistsCache[mapId]; }
        var exists = true;
        try {
            var xhr = new XMLHttpRequest();
            xhr.open('HEAD', mapDataUrl(mapId), false);
            xhr.send();
            // status 0 (file:// など) は判定不能なので「存在する」扱いにする
            exists = (xhr.status === 0 || xhr.status < 400);
        } catch (e) {
            exists = true;
        }
        mapExistsCache[mapId] = exists;
        if (!exists) {
            console.warn('ArchiveGuard: ' + mapDataUrl(mapId) + ' は存在しません。');
        }
        return exists;
    }

    //-------------------------------------------------------------------------
    // Game_Interpreter: 場所移動 (command201)
    //-------------------------------------------------------------------------

    var _Game_Interpreter_command201 = Game_Interpreter.prototype.command201;
    Game_Interpreter.prototype.command201 = function() {
        if (!$gameParty.inBattle() && !$gameMessage.isBusy()) {
            var mapId = (this._params[0] === 0) ?
                this._params[1] : $gameVariables.value(this._params[1]);
            if (!mapExists(mapId)) {
                $gameMessage.add(NOTICE);
                this.setWaitMode('message');
                return true;
            }
        }
        return _Game_Interpreter_command201.call(this);
    };

    // スクリプト等から直接呼ばれた場合の保険（メッセージなしで中止）
    var _Game_Player_reserveTransfer = Game_Player.prototype.reserveTransfer;
    Game_Player.prototype.reserveTransfer = function(mapId, x, y, d, fadeType) {
        if (!mapExists(mapId)) { return; }
        _Game_Player_reserveTransfer.call(this, mapId, x, y, d, fadeType);
    };

    //-------------------------------------------------------------------------
    // DataManager: HTTP エラー(404等)の黙殺を修正
    //-------------------------------------------------------------------------

    DataManager.loadDataFile = function(name, src) {
        var xhr = new XMLHttpRequest();
        var url = 'data/' + src;
        xhr.open('GET', url);
        xhr.overrideMimeType('application/json');
        xhr.onload = function() {
            if (xhr.status < 400) {
                window[name] = JSON.parse(xhr.responseText);
                DataManager.onLoad(window[name]);
            } else {
                DataManager._errorUrl = DataManager._errorUrl || url;
            }
        };
        xhr.onerror = function() {
            DataManager._errorUrl = DataManager._errorUrl || url;
        };
        window[name] = null;
        xhr.send();
    };

})();
