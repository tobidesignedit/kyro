// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title BadgeSVG
/// @notice Generates pure flat on-chain SVGs and ERC-721 metadata JSON for Kyro Tier Badges.
/// @dev Strictly flat vector art — no glow filters, no gradients, no animations.
library BadgeSVG {
    using Strings for uint8;

    function tierName(uint8 tier) internal pure returns (string memory) {
        if (tier == 4) return "Apex";
        if (tier == 3) return "Operator";
        if (tier == 2) return "Runner";
        return "Scout";
    }

    function tierDescription(uint8 tier) internal pure returns (string memory) {
        if (tier == 4) return "Kyro Apex tier badge: 12% bonus back, 30% fee discount, $50,000 max bet, 24h early access.";
        if (tier == 3) return "Kyro Operator tier badge: 10% bonus back, 20% fee discount, $10,000 max bet, 1h early access.";
        if (tier == 2) return "Kyro Runner tier badge: 7% bonus back, 10% fee discount, $2,500 max bet.";
        return "Kyro Scout tier badge: 5% bonus back, $500 max bet.";
    }

    function renderSVG(uint8 tier, bool isGranted) internal pure returns (string memory) {
        string memory inner = _renderEmblem(tier);
        string memory teamTag = isGranted
            ? '<rect x="148" y="20" width="52" height="20" rx="4" fill="#0F1318" stroke="#00C805" stroke-width="1.5"/>'
              '<text x="174" y="34" font-family="monospace" font-size="10" font-weight="700" fill="#00C805" text-anchor="middle">TEAM</text>'
            : "";

        string memory labelColor = tier == 1 ? "#86AD8E" : "#00C805";
        string memory label = _toUpper(tierName(tier));

        return string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 220" width="220" height="220">',
            '<rect width="220" height="220" rx="16" fill="#080A0D"/>',
            '<rect x="8" y="8" width="204" height="204" rx="12" fill="#0F1318" stroke="#1E2730" stroke-width="1"/>',
            inner,
            teamTag,
            '<text x="110" y="182" font-family="monospace" font-size="14" font-weight="700" letter-spacing="2" fill="',
            labelColor,
            '" text-anchor="middle">',
            label,
            "</text>",
            '<text x="110" y="199" font-family="monospace" font-size="9" letter-spacing="1.5" fill="#64748B" text-anchor="middle">KYRO TIER ',
            tier.toString(),
            "</text>",
            "</svg>"
        );
    }

    function _renderEmblem(uint8 tier) private pure returns (string memory) {
        if (tier == 4) {
            // Tier 4 Apex: #00C805 double-border hex + #FF3C7E crest accent
            return
                '<polygon points="110,30 162,60 162,120 110,150 58,120 58,60" fill="#0B160D" stroke="#00C805" stroke-width="4"/>'
                '<polygon points="110,41 152,65 152,115 110,139 68,115 68,65" fill="none" stroke="#00C805" stroke-width="1.5"/>'
                '<polygon points="110,56 124,78 110,72 96,78" fill="#FF3C7E"/>'
                '<polyline points="86,102 110,82 134,102" fill="none" stroke="#00C805" stroke-width="6" stroke-linecap="square" stroke-linejoin="miter"/>'
                '<polyline points="86,118 110,98 134,118" fill="none" stroke="#B6FFB9" stroke-width="4" stroke-linecap="square" stroke-linejoin="miter"/>'
                '<rect x="106" y="143" width="8" height="8" transform="rotate(45 110 147)" fill="#FF3C7E"/>';
        }
        if (tier == 3) {
            // Tier 3 Operator: #00C805 + #B6FFB9 circuit traces
            return
                '<polygon points="110,34 159,62 159,118 110,146 61,118 61,62" fill="#0D1E10" stroke="#00C805" stroke-width="3.5"/>'
                '<path d="M110,34 L110,64 M78,72 L96,82 L96,104 M142,72 L124,82 L124,104 M96,104 L110,114 L124,104 M110,114 L110,146" fill="none" stroke="#B6FFB9" stroke-width="2.5" stroke-linecap="square"/>'
                '<circle cx="110" cy="64" r="3.5" fill="#B6FFB9"/>'
                '<circle cx="78" cy="72" r="3.5" fill="#B6FFB9"/>'
                '<circle cx="142" cy="72" r="3.5" fill="#B6FFB9"/>'
                '<polygon points="110,74 123,82 123,98 110,106 97,98 97,82" fill="#00C805"/>';
        }
        if (tier == 2) {
            // Tier 2 Runner: #00C805 filled hex + 2 chevrons
            return
                '<polygon points="110,34 159,62 159,118 110,146 61,118 61,62" fill="#00C805"/>'
                '<polyline points="86,91 110,70 134,91" fill="none" stroke="#041405" stroke-width="7" stroke-linecap="square" stroke-linejoin="miter"/>'
                '<polyline points="86,113 110,92 134,113" fill="none" stroke="#041405" stroke-width="7" stroke-linecap="square" stroke-linejoin="miter"/>';
        }
        // Tier 1 Scout: #86AD8E hex outline + 1 chevron
        return
            '<polygon points="110,34 159,62 159,118 110,146 61,118 61,62" fill="none" stroke="#86AD8E" stroke-width="3.5"/>'
            '<polyline points="88,99 110,78 132,99" fill="none" stroke="#86AD8E" stroke-width="6" stroke-linecap="square" stroke-linejoin="miter"/>';
    }

    function buildTokenURI(uint256 tokenId, uint8 tier, bool isGranted) internal pure returns (string memory) {
        string memory name = string.concat("Kyro ", tierName(tier), " Badge #", Strings.toString(tokenId));
        string memory desc = tierDescription(tier);
        string memory svgBase64 = Base64.encode(bytes(renderSVG(tier, isGranted)));
        string memory grantedStr = isGranted ? "true" : "false";

        bytes memory json = abi.encodePacked(
            '{"name":"',
            name,
            '","description":"',
            desc,
            '","attributes":[{"trait_type":"Tier","value":"',
            tierName(tier),
            '"},{"trait_type":"Tier Level","display_type":"number","value":',
            tier.toString(),
            '},{"trait_type":"Granted","value":"',
            grantedStr,
            '"}],"image":"data:image/svg+xml;base64,',
            svgBase64,
            '"}'
        );

        return string.concat("data:application/json;base64,", Base64.encode(json));
    }

    function _toUpper(string memory str) private pure returns (string memory) {
        bytes memory b = bytes(str);
        for (uint256 i = 0; i < b.length; i++) {
            if (b[i] >= 0x61 && b[i] <= 0x7a) {
                b[i] = bytes1(uint8(b[i]) - 32);
            }
        }
        return string(b);
    }
}
