// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {BadgeSVG} from "./libraries/BadgeSVG.sol";

/// @title TierBadge
/// @notice Immutable soulbound ERC-721 tier badge with pure flat on-chain SVG metadata (ERC-4906).
contract TierBadge is ERC721, AccessControl {
    bytes32 public constant REGISTRY_ROLE = keccak256("REGISTRY_ROLE");
    bytes4 private constant _ERC4906_INTERFACE_ID = 0x49064906;

    /// @notice ERC-4906 metadata update event.
    event MetadataUpdate(uint256 _tokenId);

    struct BadgeState {
        uint8 tier;
        bool isGranted;
    }

    uint256 private _nextTokenId = 1;
    mapping(address => uint256) public tokenIdOf;
    mapping(uint256 => BadgeState) public badgeState;

    error SoulboundNonTransferable();
    error InvalidTier();
    error ZeroAddress();

    constructor(address admin) ERC721("Kyro Tier Badge", "KBADGE") {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    /// @notice Mints a new soulbound badge or updates an existing user's tier metadata.
    function mintOrUpdate(address user, uint8 tier, bool isGranted)
        external
        onlyRole(REGISTRY_ROLE)
        returns (uint256 tokenId)
    {
        if (user == address(0)) revert ZeroAddress();
        if (tier < 1 || tier > 4) revert InvalidTier();

        tokenId = tokenIdOf[user];
        if (tokenId == 0) {
            tokenId = _nextTokenId++;
            tokenIdOf[user] = tokenId;
            badgeState[tokenId] = BadgeState({tier: tier, isGranted: isGranted});
            _mint(user, tokenId);
        } else {
            badgeState[tokenId] = BadgeState({tier: tier, isGranted: isGranted});
            emit MetadataUpdate(tokenId);
        }
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        BadgeState memory st = badgeState[tokenId];
        return BadgeSVG.buildTokenURI(tokenId, st.tier, st.isGranted);
    }

    function approve(address, uint256) public pure override {
        revert SoulboundNonTransferable();
    }

    function setApprovalForAll(address, bool) public pure override {
        revert SoulboundNonTransferable();
    }

    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            revert SoulboundNonTransferable();
        }
        return super._update(to, tokenId, auth);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, AccessControl) returns (bool) {
        return interfaceId == _ERC4906_INTERFACE_ID || super.supportsInterface(interfaceId);
    }
}
